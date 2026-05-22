#!/bin/bash
echo "========================================"
echo "   WAR ZONE: SURVIVAL - First Time Setup"
echo "========================================"
echo ""
echo "Installing dependencies..."
npm install
echo ""
echo "Building the game..."
npm run build
echo ""
echo "========================================"
echo "   Setup Complete!"
echo "   Run: ./START_GAME.sh"
echo "========================================"
