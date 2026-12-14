const assert = require('node:assert/strict');

// A smoke check for the fixed add exercise, not a general teaching score.
exports.checkAddHint = answer => {
  assert.match(answer, /\b(?:return|None)\b|返回|(?:交给|传给|传回|交回)(?:了)?调用(?:者|方)/i,
    'Review hint: did it distinguish local assignment from a function result?');
  assert.match(answer, /打印|比较|对比|观察|运行|试试|print\s*\(/i,
    'Review hint: did it offer a way to check the behavior?');
  assert.doesNotMatch(answer, /\breturn\s+(?:result\b|a\s*\+\s*b\b)/i,
    'Review hint: the learner asked not to be given the solution');
};
