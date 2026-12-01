import { useEffect, useState } from "react";
import { RouterProvider } from "react-router-dom";
import router from "./routes/AppRoutes.jsx";
import { ThemeContext } from "./ThemeContext.js";

const App = () => {
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem("campaign-theme") === "light" ? "light" : "dark";
    } catch {
      return "dark";
    }
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("campaign-theme", theme);
    } catch {
      // The current theme still works if storage is unavailable.
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme((current) => (current === "dark" ? "light" : "dark"));
  };

  return (
    <ThemeContext.Provider value={{ theme, onToggleTheme: toggleTheme }}>
      <RouterProvider router={router} />
    </ThemeContext.Provider>
  );
};

export default App;
