// The commit the running service was built from. On Render, RENDER_GIT_COMMIT is set by the
// platform for the build that actually deployed, so it wins over a hand-set BUILD_SHA, which can go
// stale on the next deploy. BUILD_SHA is the fallback for Docker and other hosts.
const SHA = /^[a-f0-9]{40}$/;
export function deployedBuildSha(env = process.env) {
  return [env.RENDER_GIT_COMMIT, env.BUILD_SHA].find(value => SHA.test(value ?? '')) ?? null;
}
