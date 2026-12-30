import React from 'react';
import { Link } from 'react-router-dom';
import { Shield } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { roleHomePath } from './PortalUI';

export function ProtectedRoute({
  roles,
  children,
}: {
  roles: string[];
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-lightyellow border-t-chocolate" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas p-4">
        <div className="w-full max-w-md rounded-3xl border border-revborder bg-white p-8 text-center shadow-soft">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brandyellow text-chocolate">
            <Shield className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-xl font-black text-chocolate">Sign In Required</h2>
          <p className="mt-2 text-sm text-sectext">
            Please sign in with an authorized account to access this REVON portal.
          </p>
          <Link
            to="/account"
            className="mt-5 inline-flex rounded-full bg-brandyellow px-6 py-2.5 text-sm font-extrabold text-chocolate shadow-sm"
          >
            Go to Sign In
          </Link>
        </div>
      </div>
    );
  }

  if (!roles.includes(user.role)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas p-4">
        <div className="w-full max-w-md rounded-3xl border border-revborder bg-white p-8 text-center shadow-soft">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-[#DC2626]">
            <Shield className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-xl font-black text-chocolate">Access Restricted</h2>
          <p className="mt-2 text-sm text-sectext">
            Your account ({user.role.replace(/_/g, ' ')}) does not have permission for this portal.
          </p>
          <Link
            to={roleHomePath(user.role)}
            className="mt-5 inline-flex rounded-full bg-chocolate px-6 py-2.5 text-sm font-extrabold text-white"
          >
            Go to My Workspace
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

