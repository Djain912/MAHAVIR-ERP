const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

async function convertSvgToPng() {
  const assetsDir = path.join(__dirname, 'assets');
  
  // Icon - 1024x1024
  const iconSvg = fs.readFileSync(path.join(assetsDir, 'icon.svg'));
  await sharp(iconSvg)
    .resize(1024, 1024)
    .png()
    .toFile(path.join(assetsDir, 'icon.png'));
  console.log('✅ Created icon.png (1024x1024)');
  
  // Adaptive icon foreground - 1024x1024
  const foregroundSvg = fs.readFileSync(path.join(assetsDir, 'adaptive-icon-foreground.svg'));
  await sharp(foregroundSvg)
    .resize(1024, 1024)
    .png()
    .toFile(path.join(assetsDir, 'adaptive-icon.png'));
  console.log('✅ Created adaptive-icon.png (1024x1024)');
  
  // Splash - 1284x2778 (iPhone 14 Pro Max size)
  const splashSvg = fs.readFileSync(path.join(assetsDir, 'splash.svg'));
  await sharp(splashSvg)
    .resize(1284, 2778)
    .png()
    .toFile(path.join(assetsDir, 'splash.png'));
  console.log('✅ Created splash.png (1284x2778)');
  
  console.log('\n🎉 All icons generated successfully!');
}

convertSvgToPng().catch(console.error);
