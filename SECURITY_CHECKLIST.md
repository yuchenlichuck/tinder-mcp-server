# Security Checklist for Git Repository

## ✅ Before Pushing to GitHub

Run these commands to ensure your secrets are safe:

### 1. Check if .env is Already Tracked by Git

```bash
# Check if .env is in Git history
git log --all --full-history -- .env

# If it shows any commits, .env was previously committed! (See "Fix" section below)
```

### 2. Verify .env is Ignored

```bash
# This should output: .env (if properly ignored)
git check-ignore .env

# This should show nothing (meaning .env won't be committed)
git status | grep .env
```

### 3. Remove .env from Git Cache (If Accidentally Added)

If .env was previously committed:

```bash
# Remove from Git tracking but keep local file
git rm --cached .env
git rm --cached .env.local
git rm --cached .env.production

# Commit the removal
git commit -m "Remove sensitive .env files from repository"
```

### 4. Remove .env from Git History (If It Contains Secrets)

⚠️ **CRITICAL**: If .env with real secrets was committed, you must remove it from history:

```bash
# Install git-filter-repo (if not installed)
# On macOS:
brew install git-filter-repo

# On Ubuntu/Debian:
apt-get install git-filter-repo

# Remove .env from entire Git history
git filter-repo --invert-paths --path .env --force

# After cleaning history, you'll need to force push (WARNING: This rewrites history)
git push origin --force --all
```

**⚠️ IMPORTANT**: After removing from history:
1. **Rotate ALL secrets** that were exposed (generate new ones)
2. Update secrets in your deployment environment
3. Notify team members to re-clone the repository

### 5. Verify Current Status

```bash
# Make sure .env is listed here
cat .gitignore | grep .env

# Should show .env in red (untracked) or not at all
git status

# Should return: .env
git check-ignore .env
```

### 6. Test Before Pushing

```bash
# Create a test commit (without .env)
git add .
git status

# Verify .env is NOT in the files to be committed
# Should NOT see .env in the list

# If safe, commit and push
git commit -m "Your commit message"
git push origin main
```

## 🔒 Security Best Practices

### DO ✅

1. **Always use .gitignore**
   - ✅ .env is in .gitignore
   - ✅ .env.* variants are ignored
   - ✅ env.example is allowed

2. **Use environment templates**
   - ✅ .env.example with placeholder values
   - ✅ env.example as backup
   - ✅ Documentation referencing example files

3. **Rotate secrets if exposed**
   - Immediately generate new secrets
   - Update all environments
   - Revoke old credentials with services

4. **Use secret management**
   - GitHub Secrets for CI/CD
   - AWS Secrets Manager for production
   - Vault for enterprise deployments

5. **Verify before commits**
   ```bash
   # Always run before committing
   git diff --cached
   ```

### DON'T ❌

1. **Never commit these files:**
   - ❌ .env
   - ❌ .env.local
   - ❌ .env.production
   - ❌ Any file with real credentials

2. **Never hardcode secrets:**
   - ❌ In source code
   - ❌ In comments
   - ❌ In documentation
   - ❌ In test files

3. **Never share .env via:**
   - ❌ Email
   - ❌ Slack/Discord
   - ❌ Screenshots
   - ❌ Screen sharing with visible .env

## 🛡️ Additional Protection Layers

### 1. Pre-commit Hook

Create `.git/hooks/pre-commit` (after git init):

```bash
#!/bin/sh

# Check for .env files
if git diff --cached --name-only | grep -E '\.env$|\.env\..*'
then
    echo "❌ ERROR: Attempting to commit .env file!"
    echo "This file contains secrets and should not be committed."
    echo "If you need to share configuration, use .env.example instead."
    exit 1
fi

# Check for common secret patterns
if git diff --cached | grep -E 'API_KEY|API_SECRET|PASSWORD|TOKEN|SECRET|PRIVATE_KEY' | grep -v '.env.example'
then
    echo "⚠️  WARNING: Potential secrets detected in commit!"
    echo "Please verify you're not committing sensitive data."
    read -p "Continue anyway? (y/N): " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]
    then
        exit 1
    fi
fi
```

Make it executable:
```bash
chmod +x .git/hooks/pre-commit
```

### 2. GitHub Secret Scanning

Enable on your repository:
1. Go to Settings → Code security and analysis
2. Enable "Secret scanning"
3. Enable "Push protection"

### 3. Environment-Specific Files

For different environments:

```bash
# Development
.env.development.local  # Your personal dev settings (ignored)

# Production
.env.production.local   # Production settings (ignored)

# Shared template
.env.example           # Committed to Git ✅
```

## 🚨 If Secrets Are Exposed

### Immediate Actions

1. **Rotate ALL credentials immediately:**
   ```bash
   npm run generate-secrets
   ```

2. **Update services:**
   - Twilio: Generate new API keys
   - Facebook: Reset app secret
   - Metorial: Request new API key

3. **Check GitHub history:**
   ```bash
   # Search for leaked secrets
   git log -p | grep -i "api_key\|secret\|token"
   ```

4. **Use GitHub's secret scanner:**
   - GitHub will alert you if secrets are detected
   - Follow their remediation steps

5. **Clean history (if needed):**
   ```bash
   # Use BFG Repo Cleaner (easier than git-filter-repo)
   brew install bfg
   bfg --delete-files .env
   git reflog expire --expire=now --all
   git gc --prune=now --aggressive
   ```

### Long-term Actions

1. Enable GitHub secret scanning
2. Use a secrets manager (AWS Secrets Manager, HashiCorp Vault)
3. Implement pre-commit hooks
4. Regular security audits
5. Team training on secret management

## 📋 Verification Commands

Run before every push:

```bash
# Complete verification script
echo "🔍 Checking for sensitive files..."

# Check .env is ignored
if git check-ignore .env > /dev/null; then
    echo "✅ .env is properly ignored"
else
    echo "❌ WARNING: .env is NOT ignored!"
fi

# Check no .env in staging
if git diff --cached --name-only | grep -q ".env"; then
    echo "❌ ERROR: .env file is staged for commit!"
    exit 1
else
    echo "✅ No .env files staged"
fi

# Check for secrets in staged files
if git diff --cached | grep -qE 'sk_|pk_|api_key.*=.*[a-zA-Z0-9]{20,}'; then
    echo "⚠️  WARNING: Potential secrets detected!"
else
    echo "✅ No obvious secrets detected"
fi

echo "✅ Safe to push!"
```

## 🔗 Helpful Resources

- [GitHub Secret Scanning](https://docs.github.com/en/code-security/secret-scanning)
- [Git Filter Repo](https://github.com/newren/git-filter-repo)
- [BFG Repo Cleaner](https://rtyley.github.io/bfg-repo-cleaner/)
- [dotenv Best Practices](https://github.com/motdotla/dotenv#should-i-commit-my-env-file)

## ✅ Current Repository Status

Your repository is configured with:
- ✅ .gitignore includes .env files
- ✅ .env.example provided for reference
- ✅ .gitattributes for extra protection
- ✅ Security documentation

**Next Steps:**
1. Run verification commands above
2. Create pre-commit hook (optional but recommended)
3. Enable GitHub secret scanning
4. Document secret rotation procedures for your team

