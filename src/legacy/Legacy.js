import React, { useLayoutEffect } from 'react';
import { ChakraProvider } from '@chakra-ui/react';
import { Outlet } from 'react-router-dom';
import NavBar from './NavBar';
import './legacy.css';

// The original 2D calculators (manual and CSV input). Their global styles only
// apply while one of these pages is open.
export default function Legacy() {
  useLayoutEffect(() => {
    document.body.classList.add('legacy');
    return () => document.body.classList.remove('legacy');
  }, []);
  return (
    <ChakraProvider>
      <NavBar />
      <Outlet />
    </ChakraProvider>
  );
}
