def edit(path, subs, imp=None):
    s=open(path,encoding='utf8',newline='').read()
    crlf='\r\n' in s
    s=s.replace('\r\n','\n')
    for old,new,cnt in subs:
        c=s.count(old)
        assert c==cnt, (path, old[:80], c, cnt)
        s=s.replace(old,new)
    open(path,'w',encoding='utf8',newline='').write(s.replace('\n','\r\n') if crlf else s)
