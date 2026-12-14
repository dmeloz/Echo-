# Outil ponctuel de l'audit (pas du code de l'app) : journal des fichiers ouverts (inotify, sans dépendance).
# Limite connue : un fichier ouvert juste après la création de son dossier, avant que la surveillance y soit posée, n'est pas relevé. Usage : guet.py journal racine1 racine2 ...
import ctypes, os, struct, sys, time
libc = ctypes.CDLL("libc.so.6", use_errno=True)
IN_OPEN, IN_ACCESS, IN_CREATE, IN_ISDIR = 0x20, 0x1, 0x100, 0x40000000
fd = libc.inotify_init()
if fd < 0: sys.exit(f"inotify indisponible (errno {ctypes.get_errno()})")
wd = {}
SKIP = {"node_modules", ".git", "dist", ".vite"}
def ajoute(d):
    for racine, dossiers, _ in os.walk(d):
        dossiers[:] = [x for x in dossiers if x not in SKIP]
        w = libc.inotify_add_watch(fd, racine.encode(), IN_OPEN | IN_CREATE)
        if w >= 0: wd[w] = racine
        else: sys.stderr.write(f"surveillance impossible : {racine} (errno {ctypes.get_errno()})\n")
for r in sys.argv[2:]:
    if os.path.isdir(r): ajoute(r)
out = open(sys.argv[1], "a", buffering=1)
out.write(f"{time.time():.3f} START {len(wd)} watches\n")
while True:
    buf = os.read(fd, 65536); i = 0
    while i < len(buf):
        w, mask, cookie, n = struct.unpack_from("iIII", buf, i)
        nom = buf[i+16:i+16+n].rstrip(b"\0").decode(errors="replace"); i += 16 + n
        p = os.path.join(wd.get(w, "?"), nom)
        if mask & IN_CREATE and mask & IN_ISDIR and nom not in SKIP: ajoute(p); continue
        if mask & IN_OPEN and not (mask & IN_ISDIR): out.write(f"{time.time():.3f} {p}\n")
