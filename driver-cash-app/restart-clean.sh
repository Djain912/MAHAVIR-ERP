#!/bin/bash
# Clear Expo cache and restart driver app with correct environment

echo "🧹 Clearing Expo cache..."
npx expo start --clear

echo ""
echo "✅ Driver app restarting with fresh environment"
echo "✅ Now using API URL from .env file"
echo ""
echo "🌐 Expected to see in console:"
echo "   Env API_URL: http://172.16.248.235:5000/api"
echo "   Final API_URL: http://172.16.248.235:5000/api"
