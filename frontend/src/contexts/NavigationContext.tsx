import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { RouteConfig } from '../types/routing';
import { getNavigationRoutes, getRouteByPath } from '../config/routes';
import { API_BASE_URL } from '../config/api';

interface NavigationContextType {
  userRole: string | null;
  userPermissions: string[];
  navigationRoutes: RouteConfig[];
  currentRoute: RouteConfig | null;
  setUserRole: (role: string | null) => void;
  setUserPermissions: (permissions: string[]) => void;
  getRouteByPath: (path: string) => RouteConfig | undefined;
  isRouteAccessible: (path: string) => boolean;
  clearAuthState: () => void;
}

const NavigationContext = createContext<NavigationContextType | undefined>(undefined);

interface NavigationProviderProps {
  children: ReactNode;
}

export function NavigationProvider({ children }: NavigationProviderProps) {
  const [userRole, setUserRole] = useState<string | null>(null);
  const [userPermissions, setUserPermissions] = useState<string[]>([]);
  const [navigationRoutes, setNavigationRoutes] = useState<RouteConfig[]>([]);
  const [currentRoute, setCurrentRoute] = useState<RouteConfig | null>(null);

  // Function to perform authentication check
  const checkAuth = async () => {
    try {
      console.log('Starting auth check...');
      const res = await fetch(`${API_BASE_URL}/me`, {
        credentials: "include",
      });
      
      console.log('Auth check response status:', res.status);
      if (res.ok) {
        const data = await res.json();
        console.log('Auth check data received:', data);
        const role = data?.data?.role as string | undefined;
        const permissions = (data?.data?.adminPermissions as any) || {};
        
        console.log('Extracted role:', role, 'permissions:', permissions);

        // Convert permissions object to array of allowed permissions
        const permissionArray: string[] = [];
        if (role === 'superadmin') {
          // Superadmin has all permissions
          permissionArray.push('manageUsers', 'manageRooms', 'manageBookings', 'viewCalendar', 'manageHousekeeping', 'viewReports', 'viewRevenue', 'viewActivityLogs', 'manageBackup', 'manageSettings');
        } else if (role === 'admin') {
          // For admin, check which permissions are true
          if (permissions.manageUsers) permissionArray.push('manageUsers');
          if (permissions.manageRooms) permissionArray.push('manageRooms');
          if (permissions.manageBookings) permissionArray.push('manageBookings');
          if (permissions.viewCalendar) permissionArray.push('viewCalendar');
          if (permissions.manageHousekeeping) permissionArray.push('manageHousekeeping');
          if (permissions.viewReports) permissionArray.push('viewReports');
          if (permissions.viewRevenue) permissionArray.push('viewRevenue');
          if (permissions.viewActivityLogs) permissionArray.push('viewActivityLogs');
          if (permissions.manageBackup) permissionArray.push('manageBackup');
          if (permissions.manageSettings) permissionArray.push('manageSettings');
        } else if (role && role !== 'user') {
          // Custom admin-like roles get the permissions from adminPermissions field
          if (permissions.manageUsers) permissionArray.push('manageUsers');
          if (permissions.manageRooms) permissionArray.push('manageRooms');
          if (permissions.manageBookings) permissionArray.push('manageBookings');
          if (permissions.viewCalendar) permissionArray.push('viewCalendar');
          if (permissions.manageHousekeeping) permissionArray.push('manageHousekeeping');
          if (permissions.viewReports) permissionArray.push('viewReports');
          if (permissions.viewRevenue) permissionArray.push('viewRevenue');
          if (permissions.viewActivityLogs) permissionArray.push('viewActivityLogs');
          if (permissions.manageBackup) permissionArray.push('manageBackup');
          if (permissions.manageSettings) permissionArray.push('manageSettings');
        }

        // Treat superadmin, admin, and custom roles (non-user) as admin for navigation
        const effectiveRole: 'user' | 'admin' | null =
          (role === 'admin' || role === 'superadmin' || (role && role !== 'user'))
            ? 'admin'
            : role === 'user'
            ? 'user'
            : null;

        console.log('Setting userRole to:', role, 'effectiveRole:', effectiveRole);
        setUserRole(role ?? null);
        setUserPermissions(permissionArray);
        if (effectiveRole) {
          const routes = getNavigationRoutes(effectiveRole);
          console.log('Loaded routes:', routes?.length);
          // Filter routes based on permissions
          const filteredRoutes = routes.filter(route => {
            if (!route.requiredPermission) return true; // No permission required
            return permissionArray.includes(route.requiredPermission);
          });
          console.log('Filtered routes:', filteredRoutes?.length);
          setNavigationRoutes(filteredRoutes);
        } else {
          setNavigationRoutes([]);
        }
      } else {
        // Clear authentication state
        console.log('Auth check failed - clearing state');
        setUserRole(null);
        setUserPermissions([]);
        setNavigationRoutes([]);
      }
    } catch (error) {
      console.error('Failed to check auth status:', error);
      // Clear authentication state on error
      setUserRole(null);
      setUserPermissions([]);
      setNavigationRoutes([]);
    }
  };

  useEffect(() => {
    // Add a timeout to prevent hanging
    const timeoutId = setTimeout(() => {
      console.log('Auth check timeout - proceeding without authentication');
      setUserRole(null);
      setNavigationRoutes([]);
    }, 5000); // 5 second timeout

    checkAuth().finally(() => {
      clearTimeout(timeoutId);
    });
  }, []);

  // Listen for auth-change events (login/logout)
  useEffect(() => {
    const handleAuthChange = async (event: any) => {
      const authenticated = event.detail?.authenticated;
      console.log('Auth change event received:', authenticated);
      if (authenticated) {
        // Re-check auth status after login
        console.log('Triggering auth check after login event');
        await checkAuth();
      } else {
        // Clear auth state on logout
        console.log('Clearing auth state after logout event');
        setUserRole(null);
        setUserPermissions([]);
        setNavigationRoutes([]);
      }
    };

    window.addEventListener('auth-change', handleAuthChange as EventListener);
    return () => {
      window.removeEventListener('auth-change', handleAuthChange as EventListener);
    };
  }, []);

  // Add method to clear authentication state
  const clearAuthState = () => {
    setUserRole(null);
    setNavigationRoutes([]);
  };

  const isRouteAccessible = (path: string): boolean => {
    if (!userRole) return false;

    const route = getRouteByPath(path);
    if (!route) return false;

    // Public routes are always accessible
    if (route.isPublic) return true;

    // Treat superadmin, admin, and custom roles (non-user) as admin for route access checks
    const effectiveRole = (userRole === 'superadmin' || (userRole !== 'user' && userRole !== 'admin')) ? 'admin' : userRole;

    // Check role requirements
    if (route.requiredRole && route.requiredRole !== effectiveRole) {
      return false;
    }

    // Check permission requirements
    if (route.requiredPermission && !userPermissions.includes(route.requiredPermission)) {
      return false;
    }

    return true;
  };

  const contextValue: NavigationContextType = {
    userRole,
    userPermissions,
    navigationRoutes,
    currentRoute,
    setUserRole,
    setUserPermissions,
    getRouteByPath,
    isRouteAccessible,
    clearAuthState,
  };

  return (
    <NavigationContext.Provider value={contextValue}>
      {children}
    </NavigationContext.Provider>
  );
}

export function useNavigation() {
  const context = useContext(NavigationContext);
  if (context === undefined) {
    throw new Error('useNavigation must be used within a NavigationProvider');
  }
  return context;
}

// Hook to get current route info
export function useCurrentRoute() {
  const { currentRoute } = useNavigation();
  return currentRoute;
}

// Hook to check if user can access a route
export function useRouteAccess(path: string) {
  const { isRouteAccessible } = useNavigation();
  return isRouteAccessible(path);
}
