/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // three.js ships ESM that Next must transpile for the Anatomy Explorer
  // (react-three-fiber / drei re-export three/examples modules).
  transpilePackages: ["three"],
  images: {
    remotePatterns: [
      // Supabase Storage public/render URLs. Host is read from the env URL.
      {
        protocol: "https",
        hostname: "*.supabase.co",
      },
    ],
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "5mb",
    },
    // @react-pdf/renderer v4 breaks when webpack bundles its reconciler
    // ("Component is not a constructor"). Loading it as a native Node module
    // in server code fixes PDF generation.
    serverComponentsExternalPackages: ["@react-pdf/renderer", "web-push"],
  },
};

export default nextConfig;
