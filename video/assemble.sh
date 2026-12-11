#!/bin/bash
# Assemble the demo video from real Playwright footage + Google TTS voiceover.
# Fallback path (Remotion could not be used to render in this VM — see
# BUILD_REPORT.md): ffmpeg cards + real .webm footage + TTS + burned-in SRT.
# Run: bash video/assemble.sh
# Output: video/demo.mp4 (1080p, H.264 + AAC, <=3 min) and video/demo.srt
set -euo pipefail
cd "$(dirname "$0")"

FONT_B=/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf
FONT_R=/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf

# --- 1. Title card (6s) and closing card (16s), 1920x1080 -----------------
ffmpeg -y -v error -f lavfi -i "color=c=0x0e1626:s=1920x1080:d=6" -vf \
  "drawtext=fontfile=$FONT_B:text='Pre-Swap Token Check':fontsize=110:fontcolor=white:x=(w-text_w)/2:y=430,\
   drawtext=fontfile=$FONT_R:text='Know before you buy':fontsize=52:fontcolor=0x9fd4a8:x=(w-text_w)/2:y=580" \
  -c:v libx264 -pix_fmt yuv420p -r 30 tmp-title.mp4

ffmpeg -y -v error -f lavfi -i "color=c=0x0e1626:s=1920x1080:d=16" -vf \
  "drawtext=fontfile=$FONT_B:text='One paste. One verdict.':fontsize=96:fontcolor=white:x=(w-text_w)/2:y=380,\
   drawtext=fontfile=$FONT_B:text='Before you buy.':fontsize=96:fontcolor=0x9fd4a8:x=(w-text_w)/2:y=500,\
   drawtext=fontfile=$FONT_R:text='github.com/roxy4798/solana-preswap-token-check':fontsize=40:fontcolor=white:x=(w-text_w)/2:y=680,\
   drawtext=fontfile=$FONT_R:text='Data by CoinGecko  ·  coingecko.com':fontsize=36:fontcolor=0x8fa3bf:x=(w-text_w)/2:y=760" \
  -c:v libx264 -pix_fmt yuv420p -r 30 tmp-close.mp4

# --- 2. Normalize footage to H.264 1080p/30fps, no audio --------------------
for c in home sol two bonk; do
  ffmpeg -y -v error -i "raw/$c.webm" -c:v libx264 -pix_fmt yuv420p -r 30 -an "tmp-$c.mp4"
done

# --- 3. Concatenate: title + home + sol + two + bonk + closing --------------
printf "file 'tmp-title.mp4'\nfile 'tmp-home.mp4'\nfile 'tmp-sol.mp4'\nfile 'tmp-two.mp4'\nfile 'tmp-bonk.mp4'\nfile 'tmp-close.mp4'\n" > tmp-concat.txt
ffmpeg -y -v error -f concat -safe 0 -i tmp-concat.txt -c copy tmp-video.mp4

# --- 4. Voiceover: place each segment at its shot's start time -------------
# Segment start times (seconds) — see demo.srt; durations from ffprobe:
# S1 12.144 S2 6.264 S3 6.696 S4 9.552 S5 3.312 S6 4.512 S7 7.584 S8 2.688
# S9 8.376 S10 12.360 S11 4.944 S12 6.576 S13 3.792
ffmpeg -y -v error \
  -i vo/S1.mp3 -i vo/S2.mp3 -i vo/S3.mp3 -i vo/S4.mp3 -i vo/S5.mp3 \
  -i vo/S6.mp3 -i vo/S7.mp3 -i vo/S8.mp3 -i vo/S9.mp3 -i vo/S10.mp3 \
  -i vo/S11.mp3 -i vo/S12.mp3 -i vo/S13.mp3 \
  -filter_complex "\
[0:a]adelay=0|0[a0];[1:a]adelay=12144|12144[a1];[2:a]adelay=19720|19720[a2];\
[3:a]adelay=26416|26416[a3];[4:a]adelay=35968|35968[a4];[5:a]adelay=50920|50920[a5];\
[6:a]adelay=55432|55432[a6];[7:a]adelay=63016|63016[a7];[8:a]adelay=83320|83320[a8];\
[9:a]adelay=91696|91696[a9];[10:a]adelay=116840|116840[a10];[11:a]adelay=121784|121784[a11];\
[12:a]adelay=128360|128360[a12];\
[a0][a1][a2][a3][a4][a5][a6][a7][a8][a9][a10][a11][a12]amix=inputs=13:normalize=0[aout]" \
  -map "[aout]" -c:a aac -b:a 128k tmp-vo.m4a

# --- 5. Subtitles (generated from the VO timings above) ---------------------
cat > demo.srt <<'SRT'
1
00:00:00,000 --> 00:00:12,144
Every day, new Solana tokens appear, and people buy them from a link. Then they find out they cannot sell, or the creator printed more tokens and crashed the price.

2
00:00:12,144 --> 00:00:18,408
Pre-Swap Token Check answers one question before you buy: is this token safe?

3
00:00:19,720 --> 00:00:26,416
Paste any Solana token address. Or tap an example. Let's start with Wrapped SOL.

4
00:00:26,416 --> 00:00:35,968
The verdict is Be Careful. Two things to know: the biggest pool is less than a day old, and the top ten wallets hold most of the supply.

5
00:00:35,968 --> 00:00:39,280
Every number here is live, from CoinGecko.

6
00:00:50,920 --> 00:00:55,432
Now a brand-new token. The verdict flips to Dangerous.

7
00:00:55,432 --> 00:01:03,016
The pool is less than a day old, liquidity is tiny, and a handful of wallets control most of the supply.

8
00:01:03,016 --> 00:01:05,704
The safest move is to walk away.

9
00:01:23,320 --> 00:01:31,696
Let's try Bonk, a popular memecoin. The verdict is Be Careful. Some warning signs, but not a scam verdict.

10
00:01:31,696 --> 00:01:44,056
The thirty-day chart comes live from CoinGecko. And Jupiter shows what one SOL actually buys. Here, the swap price matches the market price, so you would get a fair deal.

11
00:01:56,840 --> 00:02:01,784
Everything runs on live CoinGecko data. No key needed to try it.

12
00:02:01,784 --> 00:02:08,360
Wallet connect is optional and read-only. This app never swaps, and never moves money.

13
00:02:08,360 --> 00:02:12,152
One paste. One verdict. Before you buy.
SRT

# --- 6. Mux: video + VO + burned-in subtitles ------------------------------
ffmpeg -y -v error -i tmp-video.mp4 -i tmp-vo.m4a \
  -filter_complex "[0:v]subtitles=demo.srt:force_style='FontName=Noto Sans,FontSize=22,PrimaryColour=&HFFFFFF&,OutlineColour=&H000000&,BorderStyle=1,Outline=2,Alignment=2,MarginV=40'[v]" \
  -map "[v]" -map 1:a -c:v libx264 -pix_fmt yuv420p -c:a aac -b:a 128k \
  -shortest -movflags +faststart demo.mp4

rm -f tmp-title.mp4 tmp-close.mp4 tmp-home.mp4 tmp-sol.mp4 tmp-two.mp4 tmp-bonk.mp4 \
      tmp-concat.txt tmp-video.mp4 tmp-vo.m4a
echo "built demo.mp4:"
ffprobe -v error -show_entries stream=width,height,codec_name -show_entries format=duration -of default=noprint_wrappers=1 demo.mp4
