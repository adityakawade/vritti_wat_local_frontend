const ContactAvatar = ({ name, compact = false }) => {
  const initials = name.split(" ").slice(0, 2).map((part) => part[0]).join("").toUpperCase();

  return (
    <span aria-hidden="true" className={`grid shrink-0 place-items-center rounded-full bg-teal-950 font-semibold text-teal-200 ${compact ? "size-8 text-xs" : "size-10 text-sm"}`}>
      {initials}
    </span>
  );
};

export default ContactAvatar;
