"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from "lucide-react";
import { STORAGE_KEYS } from "@/lib/storage";
import { useTheme } from "./ThemeProvider";

interface Point {
  x: number;
  y: number;
}

const CELL_SIZE = 16;

export function SnakeGame() {
  const { theme } = useTheme();
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const cellsRef = useRef<Point[]>([]);
  const dirRef = useRef<Point>({ x: 1, y: 0 });
  const nextDirRef = useRef<Point>({ x: 1, y: 0 });
  const foodRef = useRef<Point>({ x: 10, y: 5 });
  const colsRef = useRef(20);
  const rowsRef = useRef(10);
  const loopRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const touchStartRef = useRef<Point>({ x: 0, y: 0 });

  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(0);
  const [gamesPlayed, setGamesPlayed] = useState(0);
  const [isGameOver, setIsGameOver] = useState(false);

  const scoreRef = useRef(0);
  const highScoreRef = useRef(0);

  const drawFrame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const isDark = document.documentElement.classList.contains("dark");
    const bgColor = isDark ? "#16161A" : "#FFFFFF";
    const gridDotColor = isDark
      ? "rgba(255, 255, 255, 0.05)"
      : "rgba(24, 24, 27, 0.06)";
    const snakeHeadColor = isDark ? "#BEF264" : "#0D9488";
    const snakeBodyColor = isDark
      ? "rgba(190, 242, 100, 0.72)"
      : "rgba(13, 148, 136, 0.75)";
    const foodColor = isDark ? "#FB7185" : "#C0392B";

    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = gridDotColor;
    for (let c = 0; c < colsRef.current; c++) {
      for (let r = 0; r < rowsRef.current; r++) {
        ctx.fillRect(
          c * CELL_SIZE + CELL_SIZE / 2 - 1,
          r * CELL_SIZE + CELL_SIZE / 2 - 1,
          2,
          2
        );
      }
    }

    const foodCx = foodRef.current.x * CELL_SIZE + CELL_SIZE / 2;
    const foodCy = foodRef.current.y * CELL_SIZE + CELL_SIZE / 2;
    ctx.fillStyle = foodColor;
    ctx.beginPath();
    ctx.arc(foodCx, foodCy, CELL_SIZE * 0.34, 0, Math.PI * 2);
    ctx.fill();

    cellsRef.current.forEach((seg, idx) => {
      ctx.fillStyle = idx === 0 ? snakeHeadColor : snakeBodyColor;
      const pad = idx === 0 ? 1.5 : 2.5;
      const size = CELL_SIZE - pad * 2;
      ctx.beginPath();
      ctx.roundRect(
        seg.x * CELL_SIZE + pad,
        seg.y * CELL_SIZE + pad,
        size,
        size,
        4
      );
      ctx.fill();
    });
  }, []);

  const spawnFood = useCallback(() => {
    let valid = false;
    let candidate = { x: 5, y: 5 };
    let attempts = 0;
    while (!valid && attempts < 100) {
      candidate = {
        x: Math.floor(Math.random() * colsRef.current),
        y: Math.floor(Math.random() * rowsRef.current),
      };
      valid = !cellsRef.current.some(
        (seg) => seg.x === candidate.x && seg.y === candidate.y
      );
      attempts++;
    }
    foodRef.current = candidate;
  }, []);

  const resizeCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const wrapper = wrapperRef.current;
    if (!canvas || !wrapper) return;
    const width = wrapper.clientWidth || 320;
    const height = wrapper.clientHeight || 176;
    canvas.width = width;
    canvas.height = height;
    colsRef.current = Math.max(12, Math.floor(width / CELL_SIZE));
    rowsRef.current = Math.max(8, Math.floor(height / CELL_SIZE));
  }, []);

  const stopLoop = useCallback(() => {
    if (loopRef.current) {
      clearInterval(loopRef.current);
      loopRef.current = null;
    }
  }, []);

  const startGame = useCallback(() => {
    stopLoop();
    resizeCanvas();
    setIsGameOver(false);

    let nextGamesPlayed = 1;
    try {
      const prevPlayed = parseInt(
        localStorage.getItem(STORAGE_KEYS.SNAKE_GAMES_PLAYED) || "0",
        10
      );
      nextGamesPlayed = prevPlayed + 1;
      localStorage.setItem(
        STORAGE_KEYS.SNAKE_GAMES_PLAYED,
        String(nextGamesPlayed)
      );
      const savedHigh = parseInt(
        localStorage.getItem(STORAGE_KEYS.SNAKE_HIGH_SCORE) || "0",
        10
      );
      highScoreRef.current = savedHigh;
      setHighScore(savedHigh);
    } catch {
      // ignore
    }
    setGamesPlayed(nextGamesPlayed);

    const startX = Math.floor(colsRef.current / 3);
    const startY = Math.floor(rowsRef.current / 2);
    cellsRef.current = [
      { x: startX, y: startY },
      { x: startX - 1, y: startY },
      { x: startX - 2, y: startY },
    ];
    dirRef.current = { x: 1, y: 0 };
    nextDirRef.current = { x: 1, y: 0 };
    scoreRef.current = 0;
    setScore(0);

    spawnFood();
    drawFrame();

    loopRef.current = setInterval(() => {
      dirRef.current = nextDirRef.current;
      const head = cellsRef.current[0];
      const nextHead = {
        x: (head.x + dirRef.current.x + colsRef.current) % colsRef.current,
        y: (head.y + dirRef.current.y + rowsRef.current) % rowsRef.current,
      };

      const hitSelf = cellsRef.current.some(
        (seg) => seg.x === nextHead.x && seg.y === nextHead.y
      );

      if (hitSelf) {
        stopLoop();
        setIsGameOver(true);
        return;
      }

      cellsRef.current.unshift(nextHead);

      if (
        nextHead.x === foodRef.current.x &&
        nextHead.y === foodRef.current.y
      ) {
        scoreRef.current += 10;
        setScore(scoreRef.current);
        if (scoreRef.current > highScoreRef.current) {
          highScoreRef.current = scoreRef.current;
          setHighScore(scoreRef.current);
          try {
            localStorage.setItem(
              STORAGE_KEYS.SNAKE_HIGH_SCORE,
              String(scoreRef.current)
            );
          } catch {
            // ignore
          }
        }
        spawnFood();
      } else {
        cellsRef.current.pop();
      }

      drawFrame();
    }, 135);
  }, [drawFrame, resizeCanvas, spawnFood, stopLoop]);

  const setDirection = useCallback((dx: number, dy: number) => {
    if (dx === -dirRef.current.x && dy === -dirRef.current.y) return;
    nextDirRef.current = { x: dx, y: dy };
  }, []);

  useEffect(() => {
    startGame();
    const onResize = () => {
      resizeCanvas();
      drawFrame();
    };
    window.addEventListener("resize", onResize);
    return () => {
      stopLoop();
      window.removeEventListener("resize", onResize);
    };
  }, [drawFrame, resizeCanvas, startGame, stopLoop]);

  useEffect(() => {
    drawFrame();
  }, [theme, drawFrame]);

  return (
    <div className="mt-2.5 pt-2.5 border-t border-stone-200/80 dark:border-zinc-800/80">
      <div className="flex items-center justify-between mb-2">
        <span className="font-sans text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
          Snake
        </span>
        <div className="flex items-center gap-3">
          {gamesPlayed > 1 && (
            <span className="font-mono text-xs font-semibold text-stone-500 dark:text-zinc-400">
              HIGHEST SCORE:{" "}
              <span className="text-zinc-800 dark:text-zinc-200 font-bold">
                {highScore}
              </span>
            </span>
          )}
          <span className="font-mono text-xs font-bold text-zinc-900 dark:text-white">
            SCORE: <span className="text-rust dark:text-volt">{score}</span>
          </span>
        </div>
      </div>

      <div
        ref={wrapperRef}
        className="relative w-full h-44 rounded-[8px] overflow-hidden bg-white dark:bg-carbon shadow-inner"
      >
        <canvas
          ref={canvasRef}
          className="block w-full h-full touch-none"
          onPointerDown={(e) => {
            e.stopPropagation();
            touchStartRef.current = { x: e.clientX, y: e.clientY };
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            const dx = e.clientX - touchStartRef.current.x;
            const dy = e.clientY - touchStartRef.current.y;
            if (Math.abs(dx) < 12 && Math.abs(dy) < 12) return;
            if (Math.abs(dx) > Math.abs(dy)) {
              setDirection(dx > 0 ? 1 : -1, 0);
            } else {
              setDirection(0, dy > 0 ? 1 : -1);
            }
          }}
        />

        {isGameOver && (
          <div className="absolute inset-0 bg-alabaster/90 dark:bg-asphalt/90 backdrop-blur-xs flex flex-col items-center justify-center gap-2 p-4 text-center">
            <span className="font-display text-lg font-bold text-zinc-900 dark:text-white">
              Tangled up!
            </span>
            <span className="font-mono text-xs text-stone-600 dark:text-zinc-400">
              Keep holding that wall sit—go again!
            </span>
            <button
              type="button"
              onClick={startGame}
              className="mt-1 px-4 py-2 rounded-full bg-rust dark:bg-volt text-white dark:text-zinc-950 font-mono text-xs font-bold active:scale-95 transition cursor-pointer"
            >
              PLAY AGAIN
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-4 gap-1.5 mt-2">
        <button
          type="button"
          onClick={() => setDirection(-1, 0)}
          aria-label="Move Left"
          className="py-2 rounded-[8px] bg-white dark:bg-carbon hover:bg-stone-100 dark:hover:bg-zinc-800 active:scale-95 flex items-center justify-center text-zinc-700 dark:text-zinc-200 transition cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => setDirection(0, -1)}
          aria-label="Move Up"
          className="py-2 rounded-[8px] bg-white dark:bg-carbon hover:bg-stone-100 dark:hover:bg-zinc-800 active:scale-95 flex items-center justify-center text-zinc-700 dark:text-zinc-200 transition cursor-pointer"
        >
          <ArrowUp className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => setDirection(0, 1)}
          aria-label="Move Down"
          className="py-2 rounded-[8px] bg-white dark:bg-carbon hover:bg-stone-100 dark:hover:bg-zinc-800 active:scale-95 flex items-center justify-center text-zinc-700 dark:text-zinc-200 transition cursor-pointer"
        >
          <ArrowDown className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => setDirection(1, 0)}
          aria-label="Move Right"
          className="py-2 rounded-[8px] bg-white dark:bg-carbon hover:bg-stone-100 dark:hover:bg-zinc-800 active:scale-95 flex items-center justify-center text-zinc-700 dark:text-zinc-200 transition cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
