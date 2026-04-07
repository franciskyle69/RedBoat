// Consolidated route guard component - replaces multiple redundant guard files
import React, { useState, useEffect, Suspense } from 'react';
import { Navigate, useLocation, Outlet } from 'react-router-dom';
import { routingManager } from '../utils/routeUtils';
import { API_BASE_URL } from '../config/api';
import { RoutePermission } from '../types/routing';
import { UserContext } from '../types/routing';
import { useNavigation } from '../contexts/NavigationContext';

interface RouteGuardProps {
  children?: React.ReactNode;
  requiredRole?: 'user' | 'admin';
  requiredPermission?: string;
  fallback?: React.ReactNode;
}

export function RouteGuard({ 
  children, 
  requiredRole, 
  requiredPermission,
  fallback 
}: RouteGuardProps): JSX.Element | null {
  const { userRole, userPermissions, isRouteAccessible } = useNavigation();
  const [blocked, setBlocked] = useState<boolean>(false);
  const location = useLocation();

  // If userRole is null, not authenticated
  if (userRole === null) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // If blocked, redirect to /blocked
  if (blocked && location.pathname !== '/blocked') {
    return <Navigate to="/blocked" replace />;
  }

  // Check if route is accessible (includes role and permission checks)
  if (!isRouteAccessible(location.pathname)) {
    const redirectTo = (userRole !== 'user') ? '/admin' : '/dashboard';
    return <Navigate to={redirectTo} replace />;
  }

  return (
    <Suspense fallback={fallback || <LoadingSpinner />}>
      {children || <Outlet />}
    </Suspense>
  );
}

// Specific route guards
export function AdminRouteGuard({ children }: { children?: React.ReactNode }) {
  return (
    <RouteGuard requiredRole="admin">
      {children}
    </RouteGuard>
  );
}

export function UserRouteGuard({ children }: { children?: React.ReactNode }) {
  return (
    <RouteGuard requiredRole="user">
      {children}
    </RouteGuard>
  );
}

export function PublicRouteGuard({ children }: { children?: React.ReactNode }) {
  return (
    <RouteGuard>
      {children}
    </RouteGuard>
  );
}

// Loading spinner component
function LoadingSpinner() {
  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '50vh',
      padding: '20px'
    }}>
      <div style={{
        width: '40px',
        height: '40px',
        border: '4px solid #f3f3f3',
        borderTop: '4px solid #0ea5e9',
        borderRadius: '50%',
        animation: 'spin 1s linear infinite'
      }}></div>
      <p style={{
        marginTop: '16px',
        color: '#64748b',
        fontSize: '14px'
      }}>Loading...</p>
      <style>{`
        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}

// Hook for route permissions
export function useRoutePermission(path: string): RoutePermission {
  const [permission, setPermission] = useState<RoutePermission>({ canAccess: false });

  useEffect(() => {
    const routePermission = routingManager.checkRoutePermission(path);
    setPermission(routePermission);
  }, [path]);

  return permission;
}

// Hook for navigation routes
export function useNavigationRoutes() {
  const [routes, setRoutes] = useState(routingManager.getNavigationRoutes());

  useEffect(() => {
    const updateRoutes = () => {
      const availableRoutes = routingManager.getNavigationRoutes();
      setRoutes(availableRoutes);
    };

    updateRoutes();
  }, []);

  return routes;
}

// Hook for breadcrumbs
export function useBreadcrumbs() {
  const location = useLocation();
  const [breadcrumbs, setBreadcrumbs] = useState(routingManager.getBreadcrumbs(location.pathname));

  useEffect(() => {
    const currentBreadcrumbs = routingManager.getBreadcrumbs(location.pathname);
    setBreadcrumbs(currentBreadcrumbs);
  }, [location.pathname]);

  return breadcrumbs;
}
