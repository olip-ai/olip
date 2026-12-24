// css-select 4 and 5 still use the isTag export removed in domutils 4.
// Keep all traversal on the patched implementation. Remove this adapter
// when the website's search and build tools support css-select 7.
module.exports = { ...require('domutils-current'), isTag: require('domhandler').isTag };
