import {promises} from 'fs';
import {JSDOM} from 'jsdom';
import * as core from '@actions/core';
import find from 'recursive-path-finder-regexp';
import {inlineSvgInPage, loadMermaidConfig, selectCssFile} from './lib.js';

// Utility functions
const zip = (a, b) => a.map((k, i) => [k, b[i]]);

// Constants
const baseRegex = process.env.fileRegex;
const cssRegex = process.env.cssRegex;
const baseFolder = process.env.rootFolder;
const tomlFile = process.env.configFile;
const configPath = process.env.configPath;

core.info(
    'Configuration:\n' +
  `file-regex = ${baseRegex}\n` +
  `css-regex = ${cssRegex}\n` +
  `base folder = ${baseFolder}\n` +
  `toml configuration file = ${tomlFile}`,
);

// Main functions
/**
 * Retrieve all index.html files starting from `dirName`
 * and convert each mermaid code into SVG code.
 * NB! Rewrites the index files it finds!
 * @param {String} dirName - The root directory in which the search will occur.
 * @param {Object} mermaidConfig - The configuration for the mermaid CLI.
 */
async function rewritePages(dirName, mermaidConfig) {
  // get all index.html (in all sub directories)
  const files = await getHtmlIndexes(dirName);
  // load the js dom environment to find every .mermaid instances
  const fileLoaded = await Promise.all(files.map((file) => {
    console.log(file);
    return JSDOM.fromFile(file);
  }));
  // for each index, convert mermaid specification into plain svg code
  for (const [file, page] of zip(files, fileLoaded)) {
    await inlineSvgInPage(page, mermaidConfig);
    // produce the side effect, i.e., writing the page with the svg inlined
    await promises.writeFile(file, page.serialize());
  }
}

/**
 * Retrieve all index.html files starting from `dirName`.
 * @param {String} dirName - The root directory in which the search will occur.
 * @return {Array} - A list of all index.html files.
 */
async function getHtmlIndexes(dirName) {
  return find(
      new RegExp(baseRegex),
      {
        basePath: dirName,
        isAbsoluteResultsPath: true,
      },
  );
}

/**
 * Select the CSS file, then rewrite the pages.
 * If the CSS file is ambiguous, fail before rendering or writing anything.
 */
async function main() {
  let cssFile;
  try {
    cssFile = selectCssFile(baseFolder, cssRegex);
  } catch (error) {
    core.setFailed(error.message);
    return;
  }
  core.info(cssFile ?
    `Selected CSS file: ${cssFile}` :
    'No CSS file matches css-file-regex, rendering without custom CSS');
  const mermaidConfig = await loadMermaidConfig(tomlFile, cssFile, configPath);
  await rewritePages(baseFolder, mermaidConfig);
  console.log('Page rewriting complete!');
}

await main();
