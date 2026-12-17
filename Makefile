.PHONY: help install dev build start lint typecheck test test-rules test-e2e check clean deploy-rules firebase-login

help: ## Show available commands
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "\033[36m%-16s\033[0m %s\n", $$1, $$2}'

install: ## Install npm dependencies
	npm install

dev: ## Start local Next.js dev server (Turbopack)
	npm run dev

build: ## Run production Next.js build
	npm run build

start: ## Start production Next.js server
	npm run start

lint: ## Run ESLint via Next.js
	npm run lint

typecheck: ## Run TypeScript type checking
	npx tsc --noEmit

test: ## Run unit tests (Vitest)
	npm test

test-rules: ## Run Firestore security rules tests against local emulator
	firebase emulators:exec --only firestore --project demo-npsf-legcember "npm run test:rules"

test-e2e: ## Run Playwright E2E smoke tests against local Firebase emulators
	firebase emulators:exec --only auth,firestore --project demo-npsf-legcember "npm run test:e2e"

check: test typecheck lint build ## Run tests, typecheck, lint, and production build

clean: ## Remove build artifacts and TypeScript cache
	rm -rf .next tsconfig.tsbuildinfo

deploy-rules: ## Deploy Firestore security rules and indexes to Firebase
	firebase deploy --only firestore

firebase-login: ## Re-authenticate Firebase CLI
	firebase login --reauth
