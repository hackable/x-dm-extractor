# X DM Extractor Chrome Extension

Extract, enrich, and export your X (Twitter) Direct Messages to CSV with LinkedIn profile enrichment.

## Features

- **DM Extraction**: Automatically scrolls and extracts all visible DM threads
- **LinkedIn Enrichment**: Searches for LinkedIn profiles of message senders
- **CSV Export**: Export all data to CSV format for analysis
- **Deduplication**: Automatically dedupes threads across multiple extraction sessions
- **Local Storage**: All data stored locally in Chrome storage
- **Privacy-Focused**: No external servers required (except for optional enrichment)

## Installation

1. Build the extension:
```bash
pnpm install
pnpm build
```

2. Load in Chrome:
   - Open Chrome and navigate to `chrome://extensions/`
   - Enable "Developer mode" (top right)
   - Click "Load unpacked"
   - Select the `dist` folder from this project

## Usage

1. **Navigate to X DMs**: Go to https://x.com/messages
2. **Open Extension**: Click the extension icon in Chrome toolbar
3. **Start Extraction**: Click "Start Extraction" button
   - The extension will automatically scroll and extract all visible DMs
   - Progress is shown in real-time
4. **Export to CSV**: Click "Export to CSV" to download your data
5. **LinkedIn Enrichment** (Optional): Click "Start LinkedIn Enrichment" to search for LinkedIn profiles

## CSV Format

The exported CSV includes:
- Thread ID
- Thread URL
- Sender Name
- Sender Handle
- Message Snippet (latest message)
- Timestamp
- LinkedIn URL (if enriched)
- Confidence Score (for LinkedIn matches)
- Source (always "x_dm")
- Ingested At (timestamp of extraction)

## Settings

Configure extraction behavior in the popup:
- **Enable Enrichment**: Toggle LinkedIn search on/off
- **Auto-scroll**: Enable/disable automatic scrolling
- **Max threads**: Limit number of threads to extract

## Data Management

- **Clear All Data**: Remove all stored DM data from Chrome storage
- **Dedupe**: Automatic - prevents duplicate threads across sessions
- **Storage**: Uses Chrome's local storage (data stays on your device)

## Technical Details

### Architecture
- **Content Script**: Injects into X.com to read DOM and extract DMs
- **Service Worker**: Handles data processing, enrichment, and CSV export
- **Popup UI**: React-based control panel for user interaction

### Enrichment
Currently uses mock enrichment. To implement real enrichment:
1. Set up a search API (Brave, SerpAPI, or custom proxy)
2. Update `performLinkedInSearch` in background service
3. Add API keys to extension settings

### Rate Limiting
- Scroll delay: 2 seconds between scrolls
- Enrichment delay: 500ms between requests
- Configurable in code

## Development

### Project Structure
```
x-dm-extractor/
├── chrome-extension/       # Extension manifest and background
├── pages/
│   ├── popup/             # Popup UI (React)
│   └── content/           # Content scripts
│       └── src/matches/
│           └── dmExtractor/  # DM extraction logic
├── dist/                  # Built extension (load this in Chrome)
└── packages/              # Shared packages
```

### Key Files
- `chrome-extension/manifest.ts` - Extension manifest
- `chrome-extension/src/background/index.ts` - Service worker
- `pages/popup/src/Popup.tsx` - Popup UI
- `pages/content/src/matches/dmExtractor/index.ts` - Content script

### Build Commands
```bash
pnpm install    # Install dependencies
pnpm build      # Build extension
pnpm dev        # Development mode with hot reload
```

## Limitations

- Only extracts visible DMs (requires scrolling)
- LinkedIn enrichment is currently mocked (needs API integration)
- X.com UI changes may break selectors (update required)
- Rate limits on X.com may affect extraction speed

## Privacy & Security

- All data stored locally in Chrome storage
- No external servers contacted (except optional enrichment API)
- No tracking or analytics
- User must explicitly trigger extraction

## Troubleshooting

### Extension not working?
1. Check you're on https://x.com/messages
2. Reload the extension in chrome://extensions
3. Check console for errors (F12)

### No DMs extracted?
1. Ensure you're logged into X.com
2. Check that DMs are visible on the page
3. Try refreshing the page and restarting extraction

### Export not working?
1. Check Chrome downloads settings
2. Ensure you have DMs extracted (check stats in popup)

## Future Enhancements

- [ ] Real LinkedIn API integration
- [ ] Batch processing for large DM lists
- [ ] Export to Google Sheets/Airtable
- [ ] Full message history extraction
- [ ] Keyword tagging and categorization
- [ ] Scheduled/automated extraction
- [ ] Entity extraction (emails, companies)
- [ ] Dashboard for viewing extracted data

## License

MIT