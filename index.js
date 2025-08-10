const fs = require("fs");
const path = require("path");
const ytdl = require("@distube/ytdl-core");
const ffmpeg = require("fluent-ffmpeg");
const ffmpegPath = require("ffmpeg-static");
const readline = require("readline");

ffmpeg.setFfmpegPath(ffmpegPath);

async function start() {
  const url = process.argv[2];
  if (!url) {
    console.error("Usage: node youtube_downloader.js <YouTube_URL>");
    process.exit(1);
  }

  console.log("Fetching video info...");
  const info = await ytdl.getInfo(url);
  const title = info.videoDetails.title.replace(/[<>:"/\\|?*]/g, "");

  const videoFormats = info.formats
    .filter(f => f.hasVideo && !f.hasAudio)
    .sort((a, b) => (b.height || 0) - (a.height || 0));

  console.log("\nAvailable Resolutions:");
  videoFormats.forEach((f, i) => {
    console.log(`${i + 1}. ${f.qualityLabel} (${f.container})`);
  });

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  rl.question("\nSelect resolution number: ", async (num) => {
    const index = parseInt(num) - 1;
    if (isNaN(index) || index < 0 || index >= videoFormats.length) {
      console.error("Invalid choice");
      rl.close();
      return;
    }

    const chosen = videoFormats[index];
    console.log(`\nDownloading "${title}" in ${chosen.qualityLabel}...`);

    const videoPath = path.resolve(__dirname, "temp_video.mp4");
    const audioPath = path.resolve(__dirname, "temp_audio.mp4");
    const outputPath = path.resolve(__dirname, `${title} (${chosen.qualityLabel}).mp4`);

    // Download video
    await new Promise((resolve, reject) => {
      ytdl(url, { format: chosen })
        .pipe(fs.createWriteStream(videoPath))
        .on("finish", resolve)
        .on("error", reject);
    });

    // Download audio
    await new Promise((resolve, reject) => {
      ytdl(url, { quality: "highestaudio" })
        .pipe(fs.createWriteStream(audioPath))
        .on("finish", resolve)
        .on("error", reject);
    });

    // Merge with ffmpeg
    ffmpeg()
      .input(videoPath)
      .input(audioPath)
      .outputOptions("-c:v copy")
      .outputOptions("-c:a aac")
      .save(outputPath)
      .on("progress", (p) => {
        process.stdout.write(`\rMerging: ${p.percent ? p.percent.toFixed(2) : "?"}%`);
      })
      .on("end", () => {
        console.log(`\n✅ Download complete: ${outputPath}`);
        // Clean up temp files
        fs.unlinkSync(videoPath);
        fs.unlinkSync(audioPath);
        rl.close();
      })
      .on("error", (err) => {
        console.error("Error:", err.message);
        rl.close();
      });
  });
}

start();
