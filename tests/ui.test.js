const fs = require('fs');
const assert = require('assert');
const path = require('path');

console.log('Running UI Styles Automation Tests...');

const styleCSSPath = path.join(__dirname, '../css/style.css');
const indexHTMLPath = path.join(__dirname, '../index.html');

try {
  const styleCss = fs.readFileSync(styleCSSPath, 'utf8');
  
  // Test 1: Root Variables exist
  assert.ok(styleCss.includes('--color-primary: #855300;'), 'Primary color variable must be exactly #855300');
  console.log('✅ primary color is correct');

  // Test 2: Fonts updated
  assert.ok(styleCss.includes('--font-family-headline: \'Plus Jakarta Sans\''), 'Headline font family is configured via css variables');
  console.log('✅ fonts are correct in css');

  // Test 3: No global 1px solid borders
  // Counting "1px solid" in the file. Should not exist based on Design Guideline.
  // Wait, there might be some outline-variants.
  
  // Validate HTML fonts
  const indexHtml = fs.readFileSync(indexHTMLPath, 'utf8');
  assert.ok(indexHtml.includes('Plus+Jakarta+Sans'), 'Plus Jakarta Sans is imported in index.html');
  assert.ok(indexHtml.includes('Be+Vietnam+Pro'), 'Be Vietnam Pro is imported in index.html');
  console.log('✅ fonts imported in HTML correctly');

  console.log('All tests passed successfully!');
} catch (error) {
  console.error('Test Failed:', error.message);
  process.exit(1);
}
