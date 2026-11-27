import re,sys
from pathlib import Path
key=r'(?:baseline|with-vazir)-(?:fa_IR|en_US)'
width=r'(?:390|1280)'
num=r'(?:-1|[0-9]{1,3})'
mode=r'(?:BASELINE|WITH_VAZIR)'
locale=r'(?:fa_IR|en_US)'
surface=r'(?:overview|settings|scanner|system-status|gravity-form|gravity-flow|flow-frontend|gravityview|gravityperks)'
stage=r'(?:IDENTITY|BUILD|CORE|PACKAGES|BROWSER|OFFICIAL_RELEASE|ISOLATION|RUNTIME|VENDORS|FIXTURES|SERVER|G013|COMPLETE)'
state=r'(?:PRESENT|ABSENT|UNKNOWN|INVALID_SHAPE|UNAVAILABLE|NOT_REACHED)'
number=r'(?:[0-9]{1,6}|UNKNOWN)'
patterns=[
r'PRS_LAB_PHASE '+stage,
r'PRS_LAB_RELEASE [01]',
r'PRS_LAB_(?:CORE|EXPANDED) '+mode+' '+locale+r' (?:PASS|FAIL)',
r'PRS_LAB_ACTOR '+mode+' '+locale+r'(?: [01]){5}',
r'PRS_LAB_ACTOR_UNAVAILABLE '+mode+' '+locale,
r'PRS_LAB_MENU '+key+' '+width+r'(?: '+num+r'){9}',
r'PRS_LAB_MENU_UNAVAILABLE '+key+' '+width,
r'PRS_LAB_BUNDLE '+key+' '+width+r'(?: '+num+r'){2}',
r'PRS_LAB_ERROR '+key+' '+width+r' (?:EDITOR_[A-Z_]{1,35}|OTHER) (?:TypeError|ReferenceError|SyntaxError|RangeError|OtherError) (?:UNDEFINED_READ|NULL_READ|NOT_FUNCTION|OTHER)(?: (?:GRAVITYVIEW|PERSIANGRAVITY|WP_CORE|WP_ADMIN|OTHER_PLUGIN|UNKNOWN)){2}',
r'PRS_LAB_(?:GV_COMMIT|PICKER) '+key+' '+width+' '+num,
r'PRS_LAB_PERKS '+key+' '+width+r' [01] [01]',
r'PRS_LAB_GF '+key+' '+width+r'(?: '+num+r'){2}',
r'PRS_LAB_GP '+key+' '+width+r' (?:TARGET|OTHER|EMPTY)',
r'PRS_LAB_GRID '+key+' (?:gravity-flow|flow-frontend) '+width+r'(?: '+num+r'){6}',
r'PRS_LAB_FONT '+key+' '+surface+' '+width+r'(?: '+num+r'){3} (?:-1|[0-9]{1,5})',
r'PRS_LAB_RESTORE '+locale+r'(?: (?:EQUAL|DIFFERENT|UNAVAILABLE)){2}',
r'PRS_LAB_CLEANUP(?: [0-9]{1,3}){4}',
r'PRS_LAB_PAIR NOT_CAPTURED',
r'G013_PROFILE_CAPTURED '+mode+' '+locale+r' GRID=(?:PASS|FAIL|NOT_PROVEN)',
r'G013_LOCALIZED_OPTION profile='+key+' width='+width+' source='+state+' shape='+state+' views='+number+' malformed='+number+' target='+state+' menu='+state+' options='+number+' visible='+number+' ui_target='+state+' enabled='+state+' page_errors='+number
]
compiled=[re.compile(x) for x in patterns]
count=0
with Path(sys.argv[1]).open('r',encoding='utf-8',errors='replace') as f:
    for line in f:
        line=line.rstrip('\r\n')
        if len(line)<=700 and any(p.fullmatch(line) for p in compiled):
            if count<400: print(line)
            count+=1
print('PRS_LAB_EMITTED',min(count,400),'TRUNCATED' if count>400 else 'COMPLETE')
print('PRS_LAB_EXIT',int(sys.argv[2]))
