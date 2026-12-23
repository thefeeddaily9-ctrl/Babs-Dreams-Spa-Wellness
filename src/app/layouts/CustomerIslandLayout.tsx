import React, { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { CustomerIslandNavigation } from '@/src/components/customer/CustomerIslandNavigation';

/**
 * Dedicated luxury membership shell for the Customer Portal (`/account/*`).
 * Staff, Receptionist, and Super Admin portals remain on `PortalLayout`.
 */
export const CustomerIslandLayout: React.FC = () => {
  const location = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname]);

  return (
    <div className="min-h-screen flex flex-col aura-ambient-canvas text-[#292E29] overflow-x-clip">
      <CustomerIslandNavigation />

      <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 lg:pt-12 pb-32 lg:pb-16">
        <div className="mx-auto max-w-[1160px]">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          >
            <Outlet />
          </motion.div>
        </div>
      </main>
    </div>
  );
};
