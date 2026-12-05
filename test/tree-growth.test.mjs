import test from 'node:test'
import assert from 'node:assert/strict'
import { treeGrowthStage, treeGrowthNext } from '../src/tree-growth.js'

test('白杨生长阶段由核心题复测通过比例决定，并支持回退', () => {
  assert.deepEqual([0, 1, 25, 50, 75, 100, 50, 0].map(n => treeGrowthStage(n, 100)), [0, 1, 2, 3, 4, 4, 3, 0])
  assert.equal(treeGrowthStage(3, 0), 0)
  assert.equal(treeGrowthStage(NaN, 100), 0)
})

test('下一阶段按实际题数向上取整，满阶段和缺失数据分别处理', () => {
  assert.equal(treeGrowthNext(0, 201), 1)
  assert.equal(treeGrowthNext(1, 201), 50)
  assert.equal(treeGrowthNext(51, 201), 50)
  assert.equal(treeGrowthNext(151, 201), 0)
  assert.equal(treeGrowthNext(0, 0), null)
})
