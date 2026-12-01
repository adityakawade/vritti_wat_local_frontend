import { useState } from "react";
import { Link } from "react-router-dom";
import FormField from "../../components/ui/FormField.jsx";
import SubmitButton from "../../components/ui/SubmitButton.jsx";

const ForgotPasswordPage = () => {
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (event) => {
    event.preventDefault();
    setSubmitted(true);
  };

  return (
    <>
      <h1 className="text-xl font-semibold tracking-tight">Forgot password</h1>
      <p className="mt-2 text-sm text-muted">Enter a sample email to try the reset form.</p>

      <form className="mt-4 grid gap-3" onSubmit={handleSubmit} onChange={() => setSubmitted(false)}>
        <FormField name="email" label="Email address" type="email" autoComplete="email" />
        <SubmitButton>Request reset link</SubmitButton>
      </form>

      <p role="status" className={submitted ? "mt-3 text-sm text-muted" : "sr-only"}>
        {submitted ? "Demo submitted. Reset emails require the backend." : ""}
      </p>

      <Link to="/login" className="mt-4 inline-block text-sm text-primary underline underline-offset-4">
        Back to log in
      </Link>
    </>
  );
};

export default ForgotPasswordPage;
