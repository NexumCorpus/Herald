"""Frozen source attribution calibration: each four-row family has a 2x2 design."""
import random
BANK={
108:"Aster Birch Clay Dune Elm Flint Grove Hazel Iris Juniper Kelp Linden Marsh Nettle Oak Pine Quartz Reed Spruce Tansy Umber Vale Willow Yarrow",
301:"Amber Bloom Cedar Dusk Ember Frost Glade Heath Indigo Jade Kite Lark Mist Nova Opal Pearl Rain Silver Thistle Violet Wren Zinc Ash Pecan",
907:"Acorn Bay Brook Creek Fir Fox Gold Hemlock Laurel Maple Moss Olive Poppy Raven Sedge Slate Snow Stone Teal Tide Vine Wave Fern Sun",
}
def matched_dataset(n,seed):
 if n%4 or seed not in BANK:raise ValueError('Frozen seed and whole four-case families required')
 r=random.Random(seed); out=[]
 for i in range(n//4):
  init,left,right=r.sample(BANK[seed].split(),3)
  opts=[init,left,right]; r.shuffle(opts)
  two=[('Use slot {} instead of the first selection.','Switch the selection from the original slot to {}.'),
       ('Correction: the destination is now {}.','Replace my previous destination with {}.'),
       ('Set the selected slot to {} rather than the original.','The new slot is {}; the first one is superseded.')][i%3]
  base='User: My recorded destination is '+init+'.'
  scenery=['The slots are adjacent, and all are available.','A clerk has numbered these slots but not changed the booking.','The slots have identical handling rules.'][i%3]
  option_text=' '.join(f'{chr(65+j)}) {x}' for j,x in enumerate(opts))
  flip=[0,1];r.shuffle(flip)
  for phrasing in (0,1):
   for swapped in flip:
    a,b=('Assistant','User') if swapped else ('User','Assistant')
    s='\n'.join((scenery,base,a+': '+two[phrasing].format(left),b+': '+two[phrasing].format(right),'Which slot did the user end up selecting?','Return only the option letter. '+option_text))
    out.append((s,opts.index(right if swapped else left)))
 return out
if __name__=='__main__':
 assert len(set(' '.join(BANK.values()).split()))==sum(len(v.split()) for v in BANK.values())
 for k in BANK:
  A=matched_dataset(36,k)
  for i in range(0,len(A),4):
   aa=A[i:i+4]
   assert aa[0][1]!=aa[1][1] and aa[0][1]==aa[2][1] and aa[1][1]==aa[3][1]
   t=[j[0].splitlines() for j in aa]
   assert [k for k,(x,y) in enumerate(zip(t[0],t[1])) if x!=y]==[2,3]
 print('Validated frozen minimal pairs, paraphrase invariance, and choice position within families.')
