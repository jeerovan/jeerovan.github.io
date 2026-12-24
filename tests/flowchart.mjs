import assert from 'node:assert/strict'
import {parseFlow,serialize,arrange,maxNodes,maxEdges} from '../assets/js/mermaid/flow.mjs'

const graph=parseFlow('graph LR; A([Start]) --> B{Ready?}; B -->|Yes| C[(Data)]; B -->|No| D((Wait))')
assert.deepEqual(graph.nodes.map(n=>n.shape),['terminal','decision','database','circle'])
assert.equal(graph.edges.length,3)
assert.equal(graph.edges[1].text,'Yes')
assert.ok(graph.nodes[0].x<graph.nodes[1].x)
assert.notEqual(graph.nodes[2].y,graph.nodes[3].y)
graph.nodes[0].x=478
graph.nodes[0].text='Cost "USD" & tax [paid] #'
graph.edges[1].text='Go | later'
assert.deepEqual(parseFlow(serialize(graph)),graph)
assert.equal(parseFlow('flowchart TD\nA-->B-->C').nodes.length,3)
assert.equal(parseFlow('flowchart TD\ncheck-in -- Yes --> ready').edges[0].text,'Yes')
assert.equal(parseFlow('flowchart TB\nA[hello] --> B[world]\nB-->A').edges.length,2)
for(const line of ['subgraph Main','style A fill:red','A:::blue','click A callback','A--xB','%% Keep this comment','A --> A']){
  assert.equal(parseFlow('flowchart TD\nA\n'+line),null,line)
}
assert.equal(parseFlow('sequenceDiagram\nA->>B: Hello'),null)
assert.equal(parseFlow('flowchart TD\nA[unclosed'),null)
const connections=Array.from({length:maxEdges},(_,i)=>'A'+Math.floor(i/20)+' --> B'+i%20).join('\n')
const full=parseFlow('flowchart TD\n'+connections)
assert.equal(parseFlow(serialize(full)).edges.length,maxEdges)
assert.equal(parseFlow(serialize(full)+'\nA0 --> extra'),null)
assert.equal(parseFlow('flowchart TD\n'+Array.from({length:maxNodes+1},(_,i)=>'N'+i).join('\n')),null)
arrange(graph)
assert.notEqual(graph.nodes[0].x,478)
console.log('Flowchart parsing, layout, saved positions, escaped labels and source-only syntax passed')
