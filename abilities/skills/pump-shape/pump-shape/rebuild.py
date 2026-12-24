def main():
    import sys,os,runpy
    from pathlib import Path
    import FreeCAD
    src,out,depth=sys.argv[1:]
    runpy.run_path(str(Path(__file__).with_name('native.py')))['build'](src,out,float(depth))
if __name__=='__main__':main()
