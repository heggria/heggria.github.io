/** A local, deterministic illustration of Recompute; no execution or network I/O. */
export type NodeId = 'source' | 'draft' | 'links' | 'review' | 'report'
export type Scenario = 'baseline' | 'changed' | 'unchanged'
export type NodeStatus = 'completed' | 'rerun' | 'reused' | 'cutoff'

export const nodes: readonly { id: NodeId; label: string; number: string; parents: readonly NodeId[] }[] = [
  { id: 'source', label: 'Read source', number: '01', parents: [] },
  { id: 'draft', label: 'Draft summary', number: '02', parents: ['source'] },
  { id: 'links', label: 'Check links', number: '03', parents: ['source'] },
  { id: 'review', label: 'Review draft', number: '04', parents: ['draft'] },
  { id: 'report', label: 'Build report', number: '05', parents: ['review', 'links'] },
]

export const statusLabels: Record<NodeStatus, string> = {
  completed: 'Completed', rerun: 'Rerun', reused: 'Reused', cutoff: 'Cutoff',
}

interface NodeValue {
  id: NodeId
  /** Canonical effective inputs, including this node's phase instruction. */
  input: string
  output: string
  reason: string
}
export type NodeState = NodeValue & (
  | { status: 'completed' }
  | { status: 'rerun'; outputChanged: boolean }
  | { status: 'reused'; reuseCause: 'outside-frontier' }
  | { status: 'cutoff'; boundary: 'unchanged-input' }
)
export interface LabState {
  scenario: Scenario
  explanation: string
  nodes: Record<NodeId, NodeState>
  totals: Record<NodeStatus, number>
}

const instructions: Record<NodeId, string> = {
  source: 'Read fixed source notes', draft: 'Extract core takeaways', links: 'Verify links in source notes',
  review: 'Review summary', report: 'Combine review and link check results',
}
const explanations: Record<Scenario, string> = {
  baseline: 'Baseline run completed. Pick a scenario to see which nodes rerun and which outputs stay cached.',
  changed: 'Both the draft instruction and output changed: Draft summary -> Review draft -> Build report rerun, while Read source and Check links are reused.',
  unchanged: 'Draft summary was forced to rerun, but its output stayed identical: Review draft and Build report sit inside the frontier with unchanged inputs, so both hit early cutoff; source and links are reused.',
}
const baselineReasons: Record<NodeId, string> = {
  source: 'Fixed source notes were read and serve as the shared baseline input for the summary and link branches.',
  draft: 'Generated the baseline summary from the source notes and draft instruction; output feeds the review step.',
  links: 'Verified links in the source notes on an independent branch from the summary.',
  review: 'Reviewed the baseline summary; output feeds the final report.',
  report: 'Combined the review and link check outputs into the saved baseline report.',
}

function effectiveInput(parents: readonly NodeId[], values: Record<NodeId, NodeState>, instruction: string) {
  return JSON.stringify([instruction, ...parents.map((parent) => values[parent].output)])
}

function evaluate(id: NodeId, values: Record<NodeId, NodeState>, expanded = false): string {
  switch (id) {
    case 'source': return 'Source: Incremental recompute processes only affected steps; reference link /notes/incremental.'
    case 'draft': return expanded ? 'Summary: Recompute only affected nodes after an input change; stop propagation if outputs stay equal.' : 'Summary: Recompute only affected nodes.'
    case 'links': return 'Link check: /notes/incremental reachable (fixed example).'
    case 'review': return `Review passed | ${values.draft.output}`
    case 'report': return `${values.review.output}\n${values.links.output}`
  }
}

export function createBaseline(): LabState {
  const values = {} as Record<NodeId, NodeState>
  for (const node of nodes) {
    values[node.id] = {
      id: node.id, status: 'completed',
      input: effectiveInput(node.parents, values, instructions[node.id]),
      output: evaluate(node.id, values),
      reason: baselineReasons[node.id],
    }
  }
  return finish('baseline', values)
}

function finish(scenario: Scenario, values: Record<NodeId, NodeState>): LabState {
  const totals: LabState['totals'] = { completed: 0, rerun: 0, reused: 0, cutoff: 0 }
  for (const node of nodes) totals[values[node.id].status] += 1
  return { scenario, explanation: explanations[scenario], nodes: values, totals }
}

/** Each scenario compares with a fresh baseline, so clicks never accumulate changes. */
export function runScenario(scenario: Scenario): LabState {
  const baseline = createBaseline()
  if (scenario === 'baseline') return baseline
  const values = {} as Record<NodeId, NodeState>
  const frontier = new Set<NodeId>(['draft'])
  for (const node of nodes) {
    if (node.parents.some((parent) => frontier.has(parent))) frontier.add(node.id)
    const previous = baseline.nodes[node.id]
    const instruction = node.id === 'draft' && scenario === 'changed'
      ? 'Extract core takeaways and include propagation boundaries' : instructions[node.id]
    const input = effectiveInput(node.parents, values, instruction)
    const common = { id: node.id, input, output: previous.output }
    if (!frontier.has(node.id)) {
      values[node.id] = { ...common, status: 'reused', reuseCause: 'outside-frontier', reason: node.id === 'source'
        ? 'Source notes did not change and sit outside the affected frontier, so the saved read is reused.'
        : 'Source notes did not change, and changes on the draft branch do not reach the link branch, so link results are reused.' }
    } else if (node.id === 'draft' || input !== previous.input) {
      const output = evaluate(node.id, values, scenario === 'changed')
      values[node.id] = { ...common, output, status: 'rerun', outputChanged: output !== previous.output,
        reason: node.id === 'draft'
          ? (scenario === 'changed' ? 'The draft instruction changed, so the summary was regenerated; the new output differs from baseline and propagates downstream.' : 'Inputs stayed the same, but this node was forced to rerun; the new output matches baseline, so downstream inputs did not change.')
          : (node.id === 'review' ? 'The incoming summary differs from baseline, changing this node\'s effective input, so review reran.' : 'The review output changed, altering the merged effective input, so the report reran while link results stayed reused.') }
    } else {
      values[node.id] = { ...common, status: 'cutoff', boundary: 'unchanged-input',
        reason: node.id === 'review'
          ? 'The upstream draft reran with the same output. This node is inside the frontier, but its effective input matches baseline, so it cuts off early and keeps the cached review.'
          : 'Build report sits in the transitive frontier of draft, but neither review nor links changed, so its effective input matches baseline and hits early cutoff.' }
    }
  }
  return finish(scenario, values)
}
