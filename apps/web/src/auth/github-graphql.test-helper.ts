import recordedCommits from './fixtures/github-commits.json'
import recorded from './fixtures/github-recorded.json'

/** The recorded answer for each of the snapshot's GraphQL queries, by operation name. */
export function recordedGraphql(body: unknown): unknown {
  const query = (body as { query: string }).query
  if (query.includes('UnwrappedSnapshot')) return recorded.graphqlSnapshot
  if (query.includes('UnwrappedRepos')) return recordedCommits.graphqlRepos
  if (query.includes('UnwrappedCommits')) return recordedCommits.graphqlCommits
  return recorded.graphqlFollowUp
}
