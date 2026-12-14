import type { NextConfig } from "next";
import { version } from "./package.json";

const isGitHubPages = process.env.GITHUB_PAGES === "true";

// GitHub Pages serves the site under /<repo-name>. In Actions, GITHUB_REPOSITORY
// is "owner/repo", so the path follows the repository name even if it is renamed.
const repoName = process.env.GITHUB_REPOSITORY?.split("/")[1] || "FlowLedger";
const pagesBasePath = `/${repoName}`;

const nextConfig: NextConfig = {
  output: "export",
  images: {
    unoptimized: true,
  },
  // basePath and assetPrefix are only needed for GitHub Pages.
  // When building for Tauri, these must be empty.
  ...(isGitHubPages && {
    basePath: pagesBasePath,
    assetPrefix: pagesBasePath,
  }),
  env: {
    NEXT_PUBLIC_BASE_PATH: isGitHubPages ? pagesBasePath : "",
    // Shown in Settings → About (only the version string reaches the client).
    NEXT_PUBLIC_APP_VERSION: version,
  },
};

export default nextConfig;
