const path = require('node:path')
module.exports = function () {}
module.exports.pitch = function (request) {
  return 'import css from ' + JSON.stringify('!!' + request) + ';\nimport {registerStyle} from ' + JSON.stringify(path.join(__dirname, 'mount-context.js')) + ';\nregisterStyle(' + JSON.stringify(this.resourcePath) + ', css.toString());\nexport default css.locals || css;\n'
}
