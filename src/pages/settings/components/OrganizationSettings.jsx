import { useState } from "react";
import { button, field, panel } from "../settingsStyles.js";

const OrganizationSettings = ({ organization, members, onRename, onMembersChange }) => {
  const [notice, setNotice] = useState("");
  const invite = (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = form.get("email").trim().toLowerCase();
    if (members.some((member) => member.email.toLowerCase() === email)) {
      setNotice("This email is already listed.");
      return;
    }
    onMembersChange([...members, { id: crypto.randomUUID(), name: "Pending invite", email, role: form.get("role"), status: "Pending" }]);
    setNotice("Demo invitation added.");
    event.currentTarget.reset();
  };

  const rename = (event) => {
    event.preventDefault();
    const name = new FormData(event.currentTarget).get("organization").trim();
    if (!name) {
      setNotice("Enter an organization name.");
      return;
    }
    onRename(name);
    setNotice("Organization renamed.");
    event.currentTarget.reset();
  };

  return (
    <section className={panel}>
      <h2 className="section-heading">Organization members</h2>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Organization members table">
        <table className="data-table min-w-128">
          <thead><tr>{["Name", "Email", "Role", "Status"].map((label) => <th key={label} scope="col" className="font-semibold">{label}</th>)}</tr></thead>
          <tbody>
            {members.map(({ id, name, email, role, status }) => (
              <tr key={id}>
                <th scope="row" className="font-medium">{name}</th><td >{email}</td>
                <td >{role}</td><td className="text-muted">{status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <details className="inset-panel">
        <summary className="cursor-pointer text-sm font-medium">Invite a teammate</summary>
        <form onSubmit={invite} className="mt-3 flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-sm">Email<input type="email" name="email" required maxLength={120} placeholder="teammate@example.com" className={field} /></label>
          <label className="grid gap-1 text-sm">Demo role<select name="role" className={field}><option>Member</option><option>Admin</option></select></label>
          <button type="submit" className={button}>Add demo invitation</button>
        </form>
      </details>
      <form onSubmit={rename} className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm">Organization name<input name="organization" required maxLength={80} placeholder={organization} className={field} /></label>
        <button type="submit" className={button}>Rename organization</button>
      </form>
      {notice && <p role="status" className="text-sm text-primary">{notice}</p>}
    </section>
  );
};

export default OrganizationSettings;
