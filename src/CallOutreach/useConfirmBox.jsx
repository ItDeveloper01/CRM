// Release V8 · Call Outreach: the app's own message box (src/MessageBox.jsx) for "Are you sure?" questions,
// used instead of the browser's window.confirm. const { confirm, confirmBox } = useConfirmBox();
// if (!(await confirm("Take back ...?"))) return;  ...and render {confirmBox} once in the component.
import { useCallback, useState } from "react";
import MessageBox from "../MessageBox";
import { MESSAGE_TYPES } from "../Constants";

export default function useConfirmBox() {
  const [question, setQuestion] = useState(null); // { message, resolve }

  const confirm = useCallback((message) => new Promise((resolve) => setQuestion({ message, resolve })), []);
  const answer = (yes) => {
    question?.resolve(yes);
    setQuestion(null);
  };

  const confirmBox = (
    <MessageBox show={!!question} type={MESSAGE_TYPES.QUESTION} message={question?.message || ""}
      confirmMode onClose={() => answer(false)} onConfirm={() => answer(true)} />
  );
  return { confirm, confirmBox };
}
