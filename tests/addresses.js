export const addresses=[
 ['Goa','India','403001'],
 ['Aix','France','13100'],
 ['Rye','United Kingdom','TN31 7AA'],
 ['Delhi','India','110001'],
 ['Patna','India','800001'],
 ['Surat','India','395003'],
 ['Cairo','Egypt','11511'],
 ['Tokyo','Japan','100-0001'],
 ['Paris','France','75001'],
 ['Rye','United States','10580']
].map(([city,country,postalCode])=>({street:'1 Oak',city,country,postalCode}))
export const invalid=[
 {street:''},{street:'  '},{street:'!?'},{street:'12345'},
 {city:''},{city:'   '},{city:'G0a'},{city:'---'},
 {country:''},{postalCode:''},{postalCode:'12345'},{postalCode:'012345'},{postalCode:'4xx001'}
]
export const legacy='Flat 4, Blue House / near market <West>  600015'
