import { useEffect, useState } from "react";

export default function useDebouncedSearch(value) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), 300);
    return () => clearTimeout(timer);
  }, [value]);
  return value ? settled : "";
}
