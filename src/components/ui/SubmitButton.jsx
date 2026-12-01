import { primary } from "./controlStyles.js";

const SubmitButton = ({ children }) => (
  <button
    type="submit"
    className={primary + " w-full cursor-pointer"}
  >
    {children}
  </button>
);

export default SubmitButton;
