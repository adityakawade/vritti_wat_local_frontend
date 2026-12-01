import { useState } from "react";
import { Link } from "react-router-dom";
import FormField from "../../components/ui/FormField.jsx";
import SubmitButton from "../../components/ui/SubmitButton.jsx";

const LoginPage = () => {
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (event) => {
    event.preventDefault();
    setSubmitted(true);
  };

  return (
    <>
      <h1 className="text-xl font-semibold tracking-tight">Log in</h1>
      <p className="mt-2 text-sm text-muted">Demo form. Use sample credentials.</p>

      <form className="mt-4 grid gap-3" onSubmit={handleSubmit} onChange={() => setSubmitted(false)}>
        <FormField name="email" label="Email address" type="email" autoComplete="username" />
        <FormField name="password" label="Password" type="password" autoComplete="current-password" />
        <SubmitButton>Log in</SubmitButton>
      </form>

      <p role="status" className={submitted ? "mt-3 text-sm text-muted" : "sr-only"}>
        {submitted ? "Demo submitted. Account sign-in requires the backend." : ""}
      </p>

      <Link to="/forgot-password" className="mt-4 inline-block text-sm text-primary underline underline-offset-4">
        Forgot password?
      </Link>
      <div className="mt-3 text-sm">
        <Link to="/dashboard" className="text-primary underline underline-offset-4">
          Open demo dashboard
        </Link>
      </div>
    </>
  );
};

export default LoginPage;
