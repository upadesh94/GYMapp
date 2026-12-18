import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@gymapp/contracts'],
};

export default nextConfig;
