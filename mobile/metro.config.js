/* The app reuses the website's content, streak logic and lesson audio straight from ../quitp-app, so there is
   one copy of each. Metro only sees files it is told to watch, hence watchFolders. */
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const web = path.resolve(__dirname, '../quitp-app');

config.watchFolders = [...(config.watchFolders || []), path.join(web, 'js'), path.join(web, 'audio')];
config.resolver.nodeModulesPaths = [path.join(__dirname, 'node_modules')];   // shared files sit outside mobile/, but use its packages

module.exports = config;
