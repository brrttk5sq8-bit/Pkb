# PhoneKeys - Smartphone as PC Keyboard

## Overview
PhoneKeys is a real-time web application that turns your smartphone into a keyboard for your PC. Users open the app on their computer to get a session code, then open the same app on their phone, enter the code, and everything they type on the phone appears instantly on the computer screen - ready to be copied and pasted anywhere.

## Architecture
- **Frontend**: React + Vite with Tailwind CSS and shadcn/ui components
- **Backend**: Express.js with WebSocket (ws library) for real-time communication
- **No database needed**: Sessions are stored in memory (ephemeral by design)

## Key Features
- Real-time text transmission via WebSocket
- 6-character session codes for pairing devices
- Auto-join via URL (e.g., /type/ABC123)
- Copy to clipboard functionality
- Mobile-optimized typing interface
- Connection status indicators
- Italian language UI

## Project Structure
- `client/src/pages/home.tsx` - PC view: shows session code, instructions, and received text
- `client/src/pages/type-page.tsx` - Phone view: code entry and typing interface
- `client/src/hooks/use-websocket.ts` - Custom WebSocket hook for real-time communication
- `server/routes.ts` - WebSocket server handling session creation, joining, and text relay

## WebSocket Protocol
Messages are JSON objects with a `type` field:
- `create_session` → `session_created` (PC creates session)
- `join_session` → `joined_session` (Phone joins with code)
- `text_input` → `text_update` (Phone sends text to PC)
- `clear_text` → `text_clear` (Either side clears text)
- `phone_connected` / `phone_disconnected` (Connection status)

## Running
- `npm run dev` starts the Express + Vite dev server on port 5000
- WebSocket endpoint: `/ws`
