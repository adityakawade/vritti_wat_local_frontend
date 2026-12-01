import { formField } from "./controlStyles.js";

const FormField = ({ name, label, type, autoComplete }) => (
  <div>
    <label htmlFor={name} className="mb-1 block text-sm font-medium">
      {label}
    </label>
    <input
      id={name}
      name={name}
      type={type}
      autoComplete={autoComplete}
      required
      className={formField + " w-full"}
    />
  </div>
);

export default FormField;
