### feat

- Added folder-scoped search to the file browser: `searchInFolder` limits a `searchUrl` search to the selected folder (sends `&folder=`), a "Search results" item returns to results across folders, a status bar shows the keyword, scope and a clear button, and "No results found" is shown for an empty result (`Browser`, `lang.searchResults`, `lang.allFolders`, `lang.allFiles`, `lang.noResults`)

### enhance

- Kept the selection highlighted while the editor is blurred (not in iframe mode); color via `--se-selection-blur-color`, `transparent` to disable (`selection`)
- Blurred the page behind an open modal or file browser; set with `--se-overlay-backdrop-filter` (`none` to disable) (`modal`, `Browser`)
- Tracked download links from the link modal as files when `uploadUrl` is set: `onFileLoad` / `onFileAction` / `onFileManagerAction` fire with `pluginName: 'link'`, and `info.delete()` (now returns a Promise) / `info.select()` work on them (`link`)
- Made `fileBrowser` work without the gallery plugins: items are inserted through the new `insertFromBrowser(item)` of `image`, `video`, `audio` or `fileUpload` (`fileBrowser`)
- Added `checkUploadSize(files, { singleSizeLimit, sizeLimit, currentSize })` (`FileManager`)
- Added `dom.utils.injectStyle`, `converter.splitFontFamily`, `converter.quoteFontFamily` and `converter.normalizeFontFamily` (`helper`)
- Added an optional existing node to `char.check(content, replaced)` so replacements count only the change in length (`char`)

### fix

- Fixed download-link URLs missing from file info and events, and file info `delete()` / `select()` failing after undo/redo or `setContents` (`FileManager`)
- Fixed gallery picker callbacks remaining after selection and intercepting later `fileBrowser` insertions (now passed as `browser.open({ onSelectfunction })`), `image.defaultFormatType: 'inline'` being ignored, and `video.defaultWidth` / `defaultHeight` applied to the wrong size slots (`imageGallery`, `videoGallery`, `audioGallery`, `fileGallery`, `fileBrowser`)
- Fixed the file browser search: results filtered again on the client, a stale list, tags, request or loading overlay after a search was cleared or found nothing, the folder list and side menu button lost during a search, and the previous folder staying selected while results came from all folders (`Browser`)
- Fixed the file browser list: `nullMessage` not shown for an empty `result`, an empty or invalid response keeping or rebuilding the list, items without `name` failing to render, and a string `thumbnail` being ignored (`Browser`, `fileBrowser`)
- Fixed toolbar inputs: intermediate IME values and the Safari IME confirmation Enter, toolbar DOM shown in the status bar on focus, a failed initialization disabling blur handling, and typed values lost or invalid values kept on blur (`toolbar`)
- Fixed the font size input and buttons: the caret's size lost or applied at the wrong position, decimal `em` / `rem` / `vw` / `vh` sizes misread, `unitMap[unit].inc` ignored, the buttons stuck after the first click, and `showDefaultSizeLabel` not labeling numeric units (`fontSize`)
- Fixed the editor inside a shadow root: selection, typing and formatting in Chrome, and find/replace highlights in Firefox and Safari (`selection`, `finder`)
- Fixed text typed after Backspace/Delete removed the last styled character getting that style back while the toolbar showed it off (#1731, `keydown`)
- Fixed image options and editing: `showHeightInput: false` (#1729) and `percentageOnlySize` in the modal, `canResize: false` edits switching block/inline or dropping mirror/rotation, align options shown without `align` in `controls`, linked images loaded without a wrapper losing link attributes, and `linkEnableFileUpload` being ignored (`image`)
- Fixed video links and tags: YouTube (start time, malformed URL, trailing slash, `youtube-nocookie.com`) and Vimeo (`query_vimeo` with `#t=`, unlisted, event, showcase, embed code) URLs, other services' links and `<iframe>` code (Dailymotion, TikTok, Loom, Wistia, ...) inserted as an unplayable `<video>`, edits not switching between `<video>` and `<iframe>`, any URL containing `youtube` / `vimeo.com` being converted, `extensions` ignored, custom `embedQuery` videos not recognized after reload, and uploads without `uploadUrl` failing silently (`video`)
- Fixed embeds: URL conversion and acceptance (Instagram, Pinterest, LinkedIn, Twitter/X, Facebook, protocol-less and protocol-relative links, official embed URLs), URL checks accepting other hosts or a relative `src`, custom services leaking between editors, tweet and blockquote detection, CodePen / Spotify / Pinterest embeds not selectable, edits showing the converted URL or ignoring changed code, a delayed `onEmbedInputBefore` applied to another embed, `charCounter_max` bypassed, script-rendered widgets (selection frame size, Delete, leftover wrapper, render watch of up to 20 seconds), and history (an insert is recorded once and updated with the rendered widget; selecting no longer writes `data-se-origin`) (`embed`)
- Fixed video and embed edits with `percentageOnlySize` resetting the width (and the revert button), resize handles reappearing after the modal despite the size options, custom patterns with the `g` / `y` flag working every other time, and Instagram posts or video iframes claimed by the wrong plugin (`video`, `embed`)
- Fixed component selection: the selection class kept after code view (not selectable again), a leftover `se-figure-selected` from undo/redo or saved content turning the cover off so a video could not be hover-selected, `select()` overriding a hook's own selection, and Backspace/Delete/Enter in an edit modal acting on the component; selection classes are now left out of history, `getContents` and `onChange` data and dropped from loaded content (`component`, `history`, `html`)
- Fixed `history.overwrite(rootKey)` writing to the current root's history, dropping the overwritten state's selection and merging a pending delayed push into it (`history`)
- Fixed uploads from the link modal and the image link tab ignoring `uploadSizeLimit` / `uploadSingleSizeLimit`, and choosing the same file again not uploading it (`link`, `image`, `fileUpload`)
- Fixed the link modal removing an existing `rel` on edit and ignoring `defaultRel.default` without `relList`, and `defaultRel.check_new_window` not applied with `openNewWindow` (`link`)
- Fixed `acceptedFormats` with wildcards or extensions and files without a MIME type, `insertBehavior` ignored for box files, and the file toolbar missing when `controls` omits `custom-as` (`fileUpload`)
- Fixed audio uploads without `uploadUrl` posting to the page URL (now `onAudioUploadError`), and changes from `onAudioUploadBefore` being ignored (`audio`)
- Fixed loading with `outputFormat: 'svg'` before the `image` plugin, `lineReconnect` errors, drawing after the button was released outside the canvas, duplicate strokes, and `lineCap` missing in SVG output (`drawing`)
- Fixed `externalLibs.katex.options` being ignored, and the font size not reset for a new equation or empty for one without a stored size (`math`)
- Fixed `font.items` font stacks and quoted names (commas, double quotes, names that need quotes, `var()`) being applied, split, labeled or lost incorrectly (`font`)
- Fixed printing and full-page mode: `document` type pages wider than the editor (#1728), padding doubled in `iframe_fullPage` with `editorStyle`, and `<head>` scripts written in code view kept unless `allowedExtraTags.script` is `true` (`viewer`)
- Fixed PDF export failing without a readable `Content-Disposition` header; it falls back to `fileName` (`exportPDF`)
- Fixed an invalid `langs` name throwing when selected; it is ignored (`codeBlock`)
- Fixed the color dropdown throwing and staying open with `disableHEXInput: true` (`ColorPicker`)
- Fixed `hr.items[].style` not applied to the inserted line (`hr`)
- Fixed warnings pointing to the obsolete `layouts` / `templates` options (`layout`, `template`)
- Fixed a multi-character `triggerChar` leaving the trigger and query text in the content (`slashCommand`)
- Fixed `limitSize` ignored for API results when `useCachingFieldData` is `false` (`autocomplete`)
- Fixed mistranslated Turkish find/replace labels: "Match Case" read as "matchbox", and "Previous Match" / "Next Match" as sports matches (#1747, `lang.finder_matchCase`, `lang.finder_prev`, `lang.finder_next`)

### change

- Removed rounded corners from file previews and thumbnails, and clicking a folder during a `searchUrl` search without `searchInFolder` now shows the whole folder (instead of filtering it by name), keeping the results under "Search results" (`Browser`)
