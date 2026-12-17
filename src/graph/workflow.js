import { StateGraph, START, END } from '@langchain/langgraph';
import { WorkflowStateAnnotation } from './state.js';
import {
  understandNode,
  researchNode,
  salesNode,
  relationshipNode,
} from './nodes.js';
import { routeEntryAction, routeAfterUnderstanding } from './edges.js';

function buildWorkflowGraph() {
  const graph = new StateGraph(WorkflowStateAnnotation)
    .addNode('understand', understandNode)
    .addNode('research', researchNode)
    .addNode('sales', salesNode)
    .addNode('relationship', relationshipNode)
    .addConditionalEdges(START, routeEntryAction, {
      understand: 'understand',
      sales: 'sales',
      relationship: 'relationship',
    })
    .addConditionalEdges('understand', routeAfterUnderstanding, {
      research: 'research',
      [END]: END,
    })
    .addEdge('research', END)
    .addEdge('sales', END)
    .addEdge('relationship', END);

  return graph.compile();
}

export const jewelleryWorkflow = buildWorkflowGraph();
