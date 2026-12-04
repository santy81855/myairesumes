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
    images: {
        domains: ["resume-profile-pic.r2.cloudflarestorage.com", "r2.myresumehero.com"],
    },

}

//"resume-profile-pic.r2.cloudflarestorage.com"

module.exports = nextConfig
