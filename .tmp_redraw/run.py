import sys, importlib, os, xml.dom.minidom
os.makedirs('out', exist_ok=True)
M = {'guilin':'guilin-karst','zjj':'zhangjiajie','khh':'kaohsiung-music-center','kili':'kilimanjaro','tiger':'tigers-nest',
     'jzg':'jiuzhaigou','dam':'three-gorges-dam','tc':'terracotta-army','harbin':'harbin-ice-world','otaru':'otaru-canal','qinbi':'matsu-qinbi','qinghai':'qinghai-lake','sendai':'sendai-castle','taroko':'taroko-gorge','socotra':'socotra','kruger':'kruger','panama':'panama-canal','pele':'footballer-brazil','reef':'great-barrier-reef','mosque':'prophets-mosque','persepolis':'persepolis','potala':'potala-palace'}
for k in sys.argv[1:]:
    mod = importlib.import_module('s_'+k)
    svg = mod.build()
    xml.dom.minidom.parseString(svg.encode('utf-8'))
    assert 'stroke' not in svg
    open('out/%s.svg'%M[k],'w',encoding='utf-8').write(svg)
    print(k, len(svg))
