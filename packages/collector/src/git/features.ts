// Pure feature extraction lives in @unwrapped/codec (git-features.ts) so the web app can run the
// same code on commits read from GitHub. Re-exported here under the collector's old names.

export {
  descending,
  gitFeatures,
  longestStreak,
  permille,
  type GitCommit as Commit,
  type GitRepoInfo as RepoInfo,
} from '@unwrapped/codec/node'
