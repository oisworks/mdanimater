import { insertNewlineContinueMarkup, markdownKeymap } from "@codemirror/lang-markdown";
import { syntaxTree } from "@codemirror/language";
import { Prec } from "@codemirror/state";
import { keymap } from "@codemirror/view";

function continueMarkdownMarkup(view) {
  const { state } = view;
  if (state.readOnly) return false;

  return insertNewlineContinueMarkup({
    state,
    dispatch(transaction) {
      const separators = [];
      transaction.changes.iterChanges((from, to, insertedFrom, _insertedTo, inserted) => {
        // The Markdown command trims whitespace before a split. When that
        // whitespace follows a list mark, the empty item still needs it for typing.
        if (from < to && inserted.lines > 1 && inserted.line(1).length === 0 &&
            /^[ \t]+$/.test(state.doc.sliceString(from, to)) &&
            syntaxTree(state).resolveInner(from, -1).name === "ListMark") {
          separators.push({ from: insertedFrom, insert: state.doc.sliceString(from, to) });
        }
      });
      if (separators.length === 0) {
        view.dispatch(transaction);
        return;
      }
      view.dispatch({
        changes: transaction.changes,
        selection: transaction.selection,
        scrollIntoView: transaction.scrollIntoView,
        userEvent: "input",
      }, { changes: separators, sequential: true });
    },
  });
}

export const markdownEditing = Prec.high(keymap.of(
  markdownKeymap.map(binding => binding.key === "Enter"
    ? { ...binding, run: continueMarkdownMarkup }
    : binding),
));
