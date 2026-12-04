const textkitAliases = require("./src/lib/pdf/textkitAliases");

/** @type {import('next').NextConfig} */
const nextConfig = {
    reactStrictMode: false,
    // Next otherwise externalizes the renderer on the server, bypassing webpack aliases.
    transpilePackages: ["@react-pdf/renderer", "@react-pdf/layout"],
    webpack(config) {
        for (const [name, target] of Object.entries(textkitAliases)) {
            config.resolve.alias[name + "$"] = target;
        }
        return config;
    },
    async headers() {
        return [
            {
                source: "/:path*",
                headers: [
                    { key: "X-Frame-Options", value: "SAMEORIGIN" },
                    { key: "X-Content-Type-Options", value: "nosniff" },
                    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
                    { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
                    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
                ],
            },
        ];
    },
    images: {
        domains: ["resume-profile-pic.r2.cloudflarestorage.com", "r2.myresumehero.com"],
    },

}

//"resume-profile-pic.r2.cloudflarestorage.com"

module.exports = nextConfig
