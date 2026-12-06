---
# TEMPLATE: a CTF writeup.
# Copy this file to  _posts/YYYY-MM-DD-challenge-name.md  (the date in the
# file name and the `date:` line should match; the name becomes the URL).
# Delete these comment lines in your copy.

title: "Event Name 2026 - Challenge Name"
date: 2026-01-01 12:00:00 +0100
# The event. Use one key per event, lower case, underscores. Give it a display
# name in _data/events.yml (e.g.  my_event_2026: My Event 2026).
categories: [my_event_2026]
# Topic tags: pwn, web, crypto, rev, misc, forensics, plus technique names.
# Always add the difficulty here too.
tags: [pwn, stack, rop, writeup, 4n7h4r4x, my_event_2026, medium]
# easy | easy-medium | medium | medium-hard | hard | insane
difficulty: medium
# Optional: words in THIS post that must stay exactly as written when a reader
# translates the page (site-wide terms live in _data/translation.yml, `keep:`).
# keep: ["Challenge Name", "my_custom_term"]
---

# [ Challenge Name ] Writeup

**Category:** Pwn (Stack - ret2libc)  
**Difficulty:** Medium  
**Author:** 4n7h4r4x  

![challenge](/assets/images/my-event-2026/challenge-name/challenge.png)

Files and sources: [GitHub repository](https://github.com/yahyamouelhi/your-repo)

## Tools Used

- `ghidra` / `gdb` for reverse engineering and debugging
- `checksec` for the binary's protections
- `python3` with `pwntools` for the exploit

---

## Overview

Two or three sentences: what the program does, what the bug is, and what the goal is (the flag, a shell, a target value).

## Initial Recon

Run `file` and `checksec`, then say what the protections mean for the attack.

```bash
file ./challenge
checksec --file=./challenge
```

## Reverse Engineering

Walk through the relevant functions. Show only the code that matters and explain why it is a problem.

```c
void vuln(void) {
    char buf[64];
    gets(buf);   // no length limit: stack buffer overflow
}
```

## The Idea

Explain the technique in plain words before the code. A reader who has never seen it should understand why it works.

## Exploit

### Step 1: Find the offset

What you did and what you saw.

### Step 2: Leak an address

What you did and what you saw.

### Step 3: Take control

What you did and what you saw.

## Solution

```python
#!/usr/bin/env python3
from pwn import *

elf = context.binary = ELF('./challenge')
io = process('./challenge')   # or remote('host', 1337)

payload = flat(b'A' * 72, 0xdeadbeef)
io.sendline(payload)
io.interactive()
```

Flag: `CTF{replace_me}`

## Key Takeaways

- The main lesson, in one sentence.
- A mistake to avoid next time.

## Helpful Resources

- [ROP Emporium](https://ropemporium.com/)
