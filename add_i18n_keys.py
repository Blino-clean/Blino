import sys
filepath = "/root/mnt/blino 2/apps/web/lib/i18n.ts"
with open(filepath, 'r', encoding='utf-8') as f:
    content = f.read()
print("File size:", len(content), "chars")
print("Has '} as const;':", '} as const;' in content)
