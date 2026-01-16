#!/bin/bash
# Install Python dependencies for PDF extraction

echo "Installing Python dependencies..."

# Try pip3 first, then pip
if command -v pip3 &> /dev/null; then
    pip3 install pdfplumber --user
elif command -v pip &> /dev/null; then
    pip install pdfplumber --user
else
    echo "pip not found, trying python -m pip..."
    python3 -m pip install pdfplumber --user || python -m pip install pdfplumber --user
fi

echo "Python dependencies installation complete"
