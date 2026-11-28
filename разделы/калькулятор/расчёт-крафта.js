function initCalculator() {
    const CRAFT = {
        SUGAR: { SLATS: 10, PLASMA: 1, DUST: 100, OUTPUT: 30 },
        CATALYST: { SUGAR: 15, DUST: 100, OUTPUT: 20 },
        ENERGY_PER_CRAFT: 1200
    };
    
    // Элементы калькулятора
    const slastInput = document.getElementById('input-slast');
    const dustInput = document.getElementById('input-dust');
    const plasmaInput = document.getElementById('input-plasma');
    const sugarInput = document.getElementById('input-sugar');
    
    const priceSlastInput = document.getElementById('price-slast');
    const priceDustInput = document.getElementById('price-dust');
    const pricePlasmaInput = document.getElementById('price-plasma');
    const priceEnergyInput = document.getElementById('price-energy');
    const priceCatalystInput = document.getElementById('price-catalyst');
    const priceSugarInput = document.getElementById('price-sugar');
    const useTaxCheckbox = document.getElementById('use-tax');
    
    const resultOutput = document.getElementById('result-output');
    const resultCost = document.getElementById('result-cost');
    const resultRevenue = document.getElementById('result-revenue');
    const resultProfit = document.getElementById('result-profit');
    // ===== ФУНКЦИИ КАЛЬКУЛЯТОРА =====
    
    function calculateResourcesFromSugar(sugarAmount) {
        const sugar = sugarAmount || 0;
        const catalystCrafts = Math.floor(sugar / CRAFT.CATALYST.SUGAR);
        const neededSugar = catalystCrafts * CRAFT.CATALYST.SUGAR;
        const neededDustForCatalyst = catalystCrafts * CRAFT.CATALYST.DUST;
        
        const sugarCrafts = Math.ceil(neededSugar / CRAFT.SUGAR.OUTPUT);
        const neededSlatsForSugar = sugarCrafts * CRAFT.SUGAR.SLATS;
        const neededPlasmaForSugar = sugarCrafts * CRAFT.SUGAR.PLASMA;
        const neededDustForSugar = sugarCrafts * CRAFT.SUGAR.DUST;
        
        return {
            sugar: neededSugar,
            slast: neededSlatsForSugar,
            plasma: neededPlasmaForSugar,
            dust: neededDustForSugar + neededDustForCatalyst,
            catalystCrafts: catalystCrafts
        };
    }
    
    function calculateSugarFromResources(slast, dust, plasma) {
        const sugarFromSlats = Math.floor(slast / CRAFT.SUGAR.SLATS);
        const sugarFromPlasma = Math.floor(plasma / CRAFT.SUGAR.PLASMA);
        const sugarFromDust = Math.floor(dust / CRAFT.SUGAR.DUST);
        
        const maxSugarCrafts = Math.min(sugarFromSlats, sugarFromPlasma, sugarFromDust);
        const sugarProduced = maxSugarCrafts * CRAFT.SUGAR.OUTPUT;
        
        return {
            sugar: sugarProduced,
            usedSlats: maxSugarCrafts * CRAFT.SUGAR.SLATS,
            usedPlasma: maxSugarCrafts * CRAFT.SUGAR.PLASMA,
            usedDust: maxSugarCrafts * CRAFT.SUGAR.DUST
        };
    }
    
    function calculateCatalyst() {
        const slast = getNumber(slastInput?.value);
        const dust = getNumber(dustInput?.value);
        const plasma = getNumber(plasmaInput?.value);
        const sugar = getNumber(sugarInput?.value);
        
        const priceSlast = getNumber(priceSlastInput?.value) || 7800;
        const priceDust = getNumber(priceDustInput?.value) || 275;
        const pricePlasma = getNumber(pricePlasmaInput?.value) || 1500;
        const priceEnergy = parseFloat(priceEnergyInput?.value) || 1.2;
        const priceCatalyst = getNumber(priceCatalystInput?.value) || 4135;
        const useTax = useTaxCheckbox?.checked || false;
        
        const costOneSugarCraft = (
            CRAFT.SUGAR.SLATS * priceSlast + 
            CRAFT.SUGAR.PLASMA * pricePlasma + 
            CRAFT.SUGAR.DUST * priceDust + 
            CRAFT.ENERGY_PER_CRAFT * priceEnergy
        ) / CRAFT.SUGAR.OUTPUT;
        
        if (priceSugarInput) priceSugarInput.value = Math.round(costOneSugarCraft);
        
        let catalystsProduced = 0;
        let totalCost = 0;
        
        if (sugar > 0) {
            const catalystCrafts = Math.floor(sugar / CRAFT.CATALYST.SUGAR);
            const neededSugar = catalystCrafts * CRAFT.CATALYST.SUGAR;
            const neededDustForCatalyst = catalystCrafts * CRAFT.CATALYST.DUST;
            const sugarCrafts = Math.ceil(neededSugar / CRAFT.SUGAR.OUTPUT);
            
            catalystsProduced = catalystCrafts * CRAFT.CATALYST.OUTPUT;
            
            const totalEnergyUsed = (sugarCrafts + catalystCrafts) * CRAFT.ENERGY_PER_CRAFT;
            const totalEnergyCost = totalEnergyUsed * priceEnergy;
            
            totalCost = (
                sugarCrafts * CRAFT.SUGAR.SLATS * priceSlast +
                sugarCrafts * CRAFT.SUGAR.PLASMA * pricePlasma +
                (sugarCrafts * CRAFT.SUGAR.DUST + neededDustForCatalyst) * priceDust +
                totalEnergyCost
            );
        } else {
            const sugarFromSlats = Math.floor(slast / CRAFT.SUGAR.SLATS);
            const sugarFromPlasma = Math.floor(plasma / CRAFT.SUGAR.PLASMA);
            const sugarFromDust = Math.floor(dust / CRAFT.SUGAR.DUST);
            const maxSugarCrafts = Math.min(sugarFromSlats, sugarFromPlasma, sugarFromDust);
            const sugarProduced = maxSugarCrafts * CRAFT.SUGAR.OUTPUT;
            const remainingDust = dust - (maxSugarCrafts * CRAFT.SUGAR.DUST);
            
            const catalystFromSugar = Math.floor(sugarProduced / CRAFT.CATALYST.SUGAR);
            const catalystFromDust = Math.floor(remainingDust / CRAFT.CATALYST.DUST);
            const maxCatalystCrafts = Math.min(catalystFromSugar, catalystFromDust);
            
            catalystsProduced = maxCatalystCrafts * CRAFT.CATALYST.OUTPUT;
            
            const totalEnergyUsed = (maxSugarCrafts + maxCatalystCrafts) * CRAFT.ENERGY_PER_CRAFT;
            const totalEnergyCost = totalEnergyUsed * priceEnergy;
            
            totalCost = (
                maxSugarCrafts * CRAFT.SUGAR.SLATS * priceSlast +
                maxSugarCrafts * CRAFT.SUGAR.PLASMA * pricePlasma +
                (maxSugarCrafts * CRAFT.SUGAR.DUST + maxCatalystCrafts * CRAFT.CATALYST.DUST) * priceDust +
                totalEnergyCost
            );
        }
        
        let revenue = catalystsProduced * priceCatalyst;
        if (useTax) revenue = revenue * 0.95;
        const profit = revenue - totalCost;
        
        if (resultOutput) resultOutput.textContent = catalystsProduced.toLocaleString('ru-RU');
        if (resultCost) resultCost.textContent = formatMoney(totalCost);
        if (resultRevenue) resultRevenue.textContent = formatMoney(revenue);
        if (resultProfit) {
            resultProfit.textContent = formatMoney(profit);
            resultProfit.style.color = profit >= 0 ? '#88d9af' : '#ff9691';
        }
        
        saveCalculatorData();
    }
    
    function saveCalculatorData() {
        try {
            const data = {
                slast: slastInput?.value,
                dust: dustInput?.value,
                plasma: plasmaInput?.value,
                sugar: sugarInput?.value,
                priceSlast: priceSlastInput?.value,
                priceDust: priceDustInput?.value,
                pricePlasma: pricePlasmaInput?.value,
                priceEnergy: priceEnergyInput?.value,
                priceCatalyst: priceCatalystInput?.value,
                useTax: useTaxCheckbox?.checked,
            };
            siteStorage.write('stalcraft_calculator', data);
        } catch (error) {
            console.error('Ошибка сохранения:', error);
        }
    }
    
    function loadCalculatorData() {
        try {
            const data = siteStorage.read('stalcraft_calculator');
            if (data) {
                if (data.slast != null) slastInput.value = data.slast;
                if (data.dust != null) dustInput.value = data.dust;
                if (data.plasma != null) plasmaInput.value = data.plasma;
                if (data.sugar != null) sugarInput.value = data.sugar;
                if (data.priceSlast != null) priceSlastInput.value = data.priceSlast;
                if (data.priceDust != null) priceDustInput.value = data.priceDust;
                if (data.pricePlasma != null) pricePlasmaInput.value = data.pricePlasma;
                if (data.priceEnergy != null) priceEnergyInput.value = data.priceEnergy;
                if (data.priceCatalyst != null) priceCatalystInput.value = data.priceCatalyst;
                if (data.useTax !== undefined) useTaxCheckbox.checked = data.useTax;
                
                setTimeout(calculateCatalyst, 100);
            }
        } catch (error) {
            console.error('Ошибка загрузки:', error);
        }
    }
    // ===== ОБРАБОТЧИКИ КАЛЬКУЛЯТОРА =====
    
    const calcInputs = [
        slastInput, dustInput, plasmaInput, sugarInput,
        priceSlastInput, priceDustInput, pricePlasmaInput,
        priceCatalystInput, priceEnergyInput, useTaxCheckbox
    ];
    
    calcInputs.forEach(input => {
        if (!input) return;
        
        if (input.type === 'checkbox') {
            input.addEventListener('change', () => {
                calculateCatalyst();
                saveCalculatorData();
            });
        } else {
            input.addEventListener('input', () => {
                calculateCatalyst();
                saveCalculatorData();
            });
        }
    });
    
    // ===== ОБРАБОТЧИКИ ДЛЯ РЕСУРСОВ =====
    
    if (sugarInput) {
        sugarInput.addEventListener('input', function() {
            const sugarAmount = getNumber(this.value);
            if (sugarAmount > 0) {
                const resources = calculateResourcesFromSugar(sugarAmount);
                if (slastInput) slastInput.value = resources.slast;
                if (plasmaInput) plasmaInput.value = resources.plasma;
                if (dustInput) dustInput.value = resources.dust;
            }
            calculateCatalyst();
        });
    }
    
    if (slastInput) {
        slastInput.addEventListener('input', function() {
            const slast = getNumber(this.value);
            if (plasmaInput) plasmaInput.value = Math.floor(slast / 10);
            if (dustInput) dustInput.value = Math.floor(slast * 30);
            
            const dust = getNumber(dustInput?.value);
            const plasma = getNumber(plasmaInput?.value);
            
            const sugarData = calculateSugarFromResources(slast, dust, plasma);
            if (sugarInput) sugarInput.value = sugarData.sugar;
            
            calculateCatalyst();
        });
    }
    
    if (dustInput) {
        dustInput.addEventListener('input', function() {
            const dust = getNumber(this.value);
            if (slastInput) slastInput.value = Math.floor(dust / 30);
            if (plasmaInput) plasmaInput.value = Math.floor(dust / 300);
            
            const slast = getNumber(slastInput?.value);
            const plasma = getNumber(plasmaInput?.value);
            
            const sugarData = calculateSugarFromResources(slast, dust, plasma);
            if (sugarInput) sugarInput.value = sugarData.sugar;
            
            calculateCatalyst();
        });
    }
    
    if (plasmaInput) {
        plasmaInput.addEventListener('input', function() {
            const plasma = getNumber(this.value);
            if (slastInput) slastInput.value = plasma * 10;
            if (dustInput) dustInput.value = plasma * 300;
            
            const slast = getNumber(slastInput?.value);
            const dust = getNumber(dustInput?.value);
            
            const sugarData = calculateSugarFromResources(slast, dust, plasma);
            if (sugarInput) sugarInput.value = sugarData.sugar;
            
            calculateCatalyst();
        });
    }
    
    loadCalculatorData();
    calculateCatalyst();
}
