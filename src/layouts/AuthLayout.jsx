import { panelSurface } from "../components/ui/controlStyles.js";
import { Outlet } from "react-router-dom";

const AuthLayout = () => (
  <main className="grid min-h-dvh place-items-center px-4 py-8">
    <div className={panelSurface + " w-full max-w-md p-4 sm:p-6"}>
      <Outlet />
    </div>
  </main>
);

export default AuthLayout;
