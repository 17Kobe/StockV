import functools, sys
sys.path.insert(0, 'scripts')
import serve_local as s
h = functools.partial(s.NoCacheHandler, directory=s.SITE)
s.Server(("127.0.0.1", 8765), h).serve_forever()
